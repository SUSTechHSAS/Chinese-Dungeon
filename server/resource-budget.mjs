const failure = (code) => Object.assign(new RangeError(code), { code });
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const roomOf = (scope) => (typeof scope === 'string' ? scope.split('\0', 1)[0] : scope);
const limits = (values) => {
  if (Object.values(values).some((value) => !Number.isSafeInteger(value) || value < 1))
    throw failure('INVALID_RESOURCE_BUDGET');
  return Object.freeze(values);
};

/** Shared delivery/hold accounting. A lease survives cancellation until its actual owner settles. */
export class RoomWorkBudget {
  #limits;
  #scopes = new Map();
  #rooms = new Map();
  #leases = new WeakMap();
  #tasks = 0;
  #bytes = 0;
  #peakTasks = 0;
  #peakBytes = 0;

  constructor({
    maxTasks = 2048,
    maxBytes = 64 * 1024 * 1024,
    maxTasksPerRoom = 512,
    maxBytesPerRoom = 32 * 1024 * 1024,
  } = {}) {
    this.#limits = limits({ maxTasks, maxBytes, maxTasksPerRoom, maxBytesPerRoom });
  }
  reserve(scope, { tasks = 1, bytes = 0 } = {}) {
    if (!counter(tasks) || tasks > 1 || !counter(bytes)) return null;
    const group = this.#scopes.get(scope) ?? { tasks: 0, bytes: 0, leases: 0 };
    const roomKey = roomOf(scope);
    const room = this.#rooms.get(roomKey) ?? { tasks: 0, bytes: 0, leases: 0 };
    if (
      tasks > this.#limits.maxTasks - this.#tasks ||
      bytes > this.#limits.maxBytes - this.#bytes ||
      tasks > this.#limits.maxTasksPerRoom - room.tasks ||
      bytes > this.#limits.maxBytesPerRoom - room.bytes
    )
      return null;
    const lease = Object.freeze({});
    this.#leases.set(lease, { scope, roomKey, tasks, bytes, active: true });
    if (!group.leases) this.#scopes.set(scope, group);
    if (!room.leases) this.#rooms.set(roomKey, room);
    group.tasks += tasks;
    group.bytes += bytes;
    group.leases++;
    room.tasks += tasks;
    room.bytes += bytes;
    room.leases++;
    this.#tasks += tasks;
    this.#bytes += bytes;
    this.#peakTasks = Math.max(this.#peakTasks, this.#tasks);
    this.#peakBytes = Math.max(this.#peakBytes, this.#bytes);
    return lease;
  }
  release(lease) {
    const record = lease && this.#leases.get(lease);
    if (!record?.active) return false;
    record.active = false;
    const group = this.#scopes.get(record.scope);
    const room = this.#rooms.get(record.roomKey);
    group.tasks -= record.tasks;
    group.bytes -= record.bytes;
    if (!--group.leases) this.#scopes.delete(record.scope);
    room.tasks -= record.tasks;
    room.bytes -= record.bytes;
    if (!--room.leases) this.#rooms.delete(record.roomKey);
    this.#tasks -= record.tasks;
    this.#bytes -= record.bytes;
    this.#leases.delete(lease);
    return true;
  }
  scopeStats(scope) {
    const group = this.#scopes.get(scope);
    return Object.freeze({ tasks: group?.tasks ?? 0, bytes: group?.bytes ?? 0 });
  }
  roomStats(namespace) {
    const room = this.#rooms.get(namespace);
    return Object.freeze({ tasks: room?.tasks ?? 0, bytes: room?.bytes ?? 0 });
  }
  stats() {
    return Object.freeze({
      tasks: this.#tasks,
      bytes: this.#bytes,
      rooms: this.#rooms.size,
      generations: this.#scopes.size,
      peakTasks: this.#peakTasks,
      peakBytes: this.#peakBytes,
      ...this.#limits,
    });
  }
}

/** Wire-byte estimates belong to the distinct Engine.IO transport, never its namespace socket. */
export class TransportBufferBudget {
  #limits;
  #buffers = new WeakMap();
  #scopes = new Map();
  #active = 0;
  #bytes = 0;
  #peakBytes = 0;

  constructor({
    maxBytes = 64 * 1024 * 1024,
    maxBytesPerRoom = 32 * 1024 * 1024,
    maxBytesPerTransport = 32 * 1024 * 1024,
    maxPacketsPerTransport = 256,
  } = {}) {
    this.#limits = limits({ maxBytes, maxBytesPerRoom, maxBytesPerTransport, maxPacketsPerTransport });
  }
  createBuffer() {
    const state = {
      bytes: 0,
      packets: 0,
      queuedBytes: 0,
      queuedPackets: 0,
      queued: new Map(),
      batches: new Map(),
      closed: false,
    };
    const buffer = Object.freeze({
      get bytes() {
        return state.bytes;
      },
      get packets() {
        return state.packets;
      },
    });
    this.#buffers.set(buffer, state);
    return buffer;
  }
  canCharge(buffer, scope, bytes) {
    const state = this.#buffers.get(buffer);
    return (
      !!state &&
      !state.closed &&
      counter(bytes) &&
      bytes > 0 &&
      state.packets < this.#limits.maxPacketsPerTransport &&
      bytes <= this.#limits.maxBytes - this.#bytes &&
      bytes <= this.#limits.maxBytesPerTransport - state.bytes &&
      bytes <= this.#limits.maxBytesPerRoom - (this.#scopes.get(roomOf(scope)) ?? 0)
    );
  }
  charge(buffer, scope, bytes) {
    if (!this.canCharge(buffer, scope, bytes)) return false;
    const state = this.#buffers.get(buffer);
    const room = roomOf(scope);
    if (!state.bytes) this.#active++;
    state.bytes += bytes;
    state.packets++;
    state.queuedBytes += bytes;
    state.queuedPackets++;
    state.queued.set(room, (state.queued.get(room) ?? 0) + bytes);
    this.#scopes.set(room, (this.#scopes.get(room) ?? 0) + bytes);
    this.#bytes += bytes;
    this.#peakBytes = Math.max(this.#peakBytes, this.#bytes);
    return true;
  }
  /** Engine.IO conn.flush only moves ownership to an in-flight batch; it releases nothing. */
  flush(buffer) {
    const state = this.#buffers.get(buffer);
    if (!state || state.closed || !state.queuedPackets) return null;
    const batch = Object.freeze({});
    state.batches.set(batch, {
      scopes: state.queued,
      bytes: state.queuedBytes,
      packets: state.queuedPackets,
    });
    state.queued = new Map();
    state.queuedBytes = state.queuedPackets = 0;
    return batch;
  }
  #release(state, record) {
    this.#bytes -= record.bytes;
    state.bytes -= record.bytes;
    state.packets -= record.packets;
    if (!state.bytes) this.#active--;
    for (const [scope, bytes] of record.scopes) {
      const remaining = this.#scopes.get(scope) - bytes;
      if (remaining) this.#scopes.set(scope, remaining);
      else this.#scopes.delete(scope);
    }
  }
  drain(buffer, batch) {
    const state = this.#buffers.get(buffer);
    const record = state?.batches.get(batch);
    if (!record) return false;
    state.batches.delete(batch);
    this.#release(state, record);
    return true;
  }
  close(buffer) {
    const state = this.#buffers.get(buffer);
    if (!state || state.closed) return false;
    state.closed = true;
    for (const record of state.batches.values()) this.#release(state, record);
    state.batches.clear();
    if (state.queuedPackets)
      this.#release(state, {
        scopes: state.queued,
        bytes: state.queuedBytes,
        packets: state.queuedPackets,
      });
    state.queued.clear();
    state.queuedBytes = state.queuedPackets = 0;
    return true;
  }
  scopeBytes(scope) {
    return this.#scopes.get(roomOf(scope)) ?? 0;
  }
  stats() {
    return Object.freeze({
      bytes: this.#bytes,
      transports: this.#active,
      rooms: this.#scopes.size,
      peakBytes: this.#peakBytes,
      ...this.#limits,
    });
  }
}

/** Inspect only the small trusted encoder prefix, never retain arbitrary rejected namespace names. */
export function socketIoPacketNamespace(packet) {
  const data = packet?.data;
  if (packet?.type !== 'message' || typeof data !== 'string' || !/^[0-6]/.test(data)) return null;
  if (data[1] !== '/') return '/';
  const prefix = data.slice(1, 44);
  const comma = prefix.indexOf(',');
  if (comma < 0) return null;
  const namespace = prefix.slice(0, comma);
  return /^\/[\w-]{0,40}$/.test(namespace) ? namespace : null;
}

/** Bind once per Engine.IO conn. Count app/control packets, not the early conn 'drain' event. */
export function trackTransportBuffer(
  conn,
  budget,
  onError = () => {},
  {
    readScope = (packet) => socketIoPacketNamespace(packet) ?? '@protocol',
    onRefuse = () => conn.close?.(true),
  } = {},
) {
  const buffer = budget.createBuffer();
  const cleanups = new Set();
  const created = (packet) => {
    let bytes;
    const data = packet?.data;
    if (data == null) bytes = 16;
    else if (typeof data === 'string') bytes = Buffer.byteLength(data) + 16;
    else if (ArrayBuffer.isView(data)) bytes = data.byteLength + 16;
    else if (data instanceof ArrayBuffer) bytes = data.byteLength + 16;
    else bytes = NaN;
    if (budget.charge(buffer, readScope(packet), bytes)) return;
    const error = failure('TRANSPORT_BUFFER_LIMIT');
    try {
      onError(error);
    } catch {
      /* Diagnostics cannot authorize another packet. */
    }
    onRefuse(error);
  };
  const flushed = () => {
    const batch = budget.flush(buffer);
    if (!batch) return;
    const transport = conn.transport;
    const target = transport?.name === 'polling' ? transport.res : transport;
    const event = transport?.name === 'polling' ? 'finish' : 'drain';
    if (!target || typeof target.once !== 'function' || typeof target.off !== 'function') {
      const error = failure('INVALID_BUFFER_TRANSPORT');
      try {
        onError(error);
      } catch {
        /* Diagnostics cannot authorize a missing completion port. */
      }
      onRefuse(error);
      return;
    }
    const cleanup = () => {
      target.off(event, completed);
      target.off('close', completed);
      cleanups.delete(cleanup);
    };
    const completed = () => {
      cleanup();
      budget.drain(buffer, batch);
    };
    cleanups.add(cleanup);
    target.once(event, completed);
    target.once('close', completed);
  };
  conn.on('packetCreate', created);
  conn.on('flush', flushed);
  conn.once('close', () => {
    conn.off('packetCreate', created);
    conn.off('flush', flushed);
    for (const cleanup of [...cleanups]) cleanup();
    budget.close(buffer);
  });
  // Any open/control packet still queued when the connection is registered is accounted too.
  for (const packet of conn.writeBuffer ?? []) {
    if (conn.readyState === 'closed') break;
    created(packet);
  }
  return buffer;
}
