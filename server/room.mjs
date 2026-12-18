import { createHash } from 'node:crypto';
import { WorldAuthority } from '../src/core/world-authority.js';
import { canStep, decodeFloorModel, ITEM } from '../src/core/floor-model.js';
import { hostWireBytes, readHostWireCertificate } from '../src/features/network/host-state-data.js';

/**
 * Bounded default room: movement and five party intents only, not the native rules host.
 * A trusted native HostProtocol room is supplied through game-server.mjs roomFactory.
 * All default mutations and publication are serialized; no Promise handler enters the old authority.
 */
export const LIMITS = Object.freeze({
  nameLength: 24,
  chatLength: 120,
  hostTimeoutMs: 60_000,
  rejoinMs: 120_000,
  offerMs: 60_000,
  actionsPerSecond: 100,
  actionBurst: 200,
  tradeItems: 20,
  controlsPerSecond: 10,
  controlBurst: 20,
});
export const ROOM_RESOURCE_LIMITS = Object.freeze({
  maxClients: 64,
  maxOffers: 128,
  maxDeparted: 64,
  maxQueued: 128,
  maxQueuedBytes: 32 * 1024 * 1024,
  maxActionBytes: 16 * 1024,
  maxFloorBytes: 16 * 1024 * 1024,
  maxLogBytes: 8 * 1024 * 1024,
  maxLedger: 256,
  maxLedgerBytes: 4 * 1024 * 1024,
  maxReplayBytes: 8 * 1024 * 1024,
});
const PING_KINDS = new Set(['look', 'help', 'danger', 'loot']);
const EMOTES = new Set(['wave', 'thanks', 'follow', 'wait']);
const SWITCHES = { redBlue: new Set(['红', '蓝']), greenPurple: new Set(['绿', '紫']) };
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
const frozenPackets = new WeakMap();
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const clean = (value, max) =>
  (typeof value === 'string' ? value : '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, max);

function refuse(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}
function positive(value, name, maximum = 64 * 1024 * 1024) {
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) throw refuse('INVALID_' + name);
  return value;
}

/** Copy pure wire data before retaining it; getters, cycles and executable values are never accepted. */
export function freezePacket(value, { maxBytes = 16 * 1024 * 1024, maxNodes = 500000, maxDepth = 64 } = {}) {
  const certificate = readHostWireCertificate(value);
  if (certificate) {
    if (certificate.nodes > maxNodes || certificate.depth > maxDepth) throw refuse('PAYLOAD_LIMIT');
    const bytes = hostWireBytes(value);
    if (bytes > maxBytes) throw refuse('PAYLOAD_LIMIT');
    return Object.freeze({ data: value, bytes });
  }
  if (value && typeof value === 'object') {
    const previous = frozenPackets.get(value);
    if (previous) {
      if (previous.bytes > maxBytes) throw refuse('PAYLOAD_LIMIT');
      return previous;
    }
  }
  const active = new WeakSet();
  let nodes = 0;
  let units = 0;
  const copy = (input, depth) => {
    if (++nodes > maxNodes || depth > maxDepth) throw refuse('PAYLOAD_LIMIT');
    if (input === null || typeof input === 'boolean') return input;
    if (typeof input === 'string') {
      units += input.length;
      if (units > maxBytes) throw refuse('PAYLOAD_LIMIT');
      return input;
    }
    if (typeof input === 'number' && Number.isFinite(input)) return input;
    if (typeof input !== 'object' || active.has(input)) throw refuse('INVALID_PAYLOAD');
    const array = Array.isArray(input);
    const prototype = Object.getPrototypeOf(input);
    if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null)
      throw refuse('INVALID_PAYLOAD');
    if (Object.getOwnPropertySymbols(input).length) throw refuse('INVALID_PAYLOAD');
    const keys = Object.getOwnPropertyNames(input);
    if (nodes + keys.length > maxNodes) throw refuse('PAYLOAD_LIMIT');
    active.add(input);
    const output = array ? [] : {};
    if (array) {
      if (input.length > maxNodes - nodes || keys.length !== input.length + 1)
        throw refuse('INVALID_PAYLOAD');
      for (let index = 0; index < input.length; index++) {
        const descriptor = Object.getOwnPropertyDescriptor(input, String(index));
        if (!descriptor || !('value' in descriptor)) throw refuse('INVALID_PAYLOAD');
        output.push(copy(descriptor.value, depth + 1));
      }
    } else {
      for (const key of keys) {
        if (forbidden.has(key)) throw refuse('INVALID_PAYLOAD');
        const descriptor = Object.getOwnPropertyDescriptor(input, key);
        if (!descriptor || !('value' in descriptor) || !descriptor.enumerable)
          throw refuse('INVALID_PAYLOAD');
        units += key.length;
        if (units > maxBytes) throw refuse('PAYLOAD_LIMIT');
        output[key] = copy(descriptor.value, depth + 1);
      }
    }
    active.delete(input);
    return Object.freeze(output);
  };
  const data = copy(value, 0);
  const bytes = Buffer.byteLength(JSON.stringify(data), 'utf8');
  if (bytes > maxBytes) throw refuse('PAYLOAD_LIMIT');
  const packet = Object.freeze({ data, bytes });
  if (data && typeof data === 'object') frozenPackets.set(data, packet);
  return packet;
}
function frame(event, data) {
  const packet = freezePacket(data);
  return Object.freeze({ event, data: packet.data, bytes: packet.bytes + event.length + 16 });
}
function fingerprint(action) {
  const canonical = (value) => {
    if (Array.isArray(value)) return value.map(canonical);
    if (!object(value)) return value;
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  };
  const body = Object.fromEntries(
    Object.entries(action).filter(([key]) => !['protocol', 'seq', 'ackRev'].includes(key)),
  );
  return createHash('sha256')
    .update(JSON.stringify(canonical(body)))
    .digest('hex');
}

export class GameRoom {
  #send;
  #onError;
  #now;
  #seed;
  #authority;
  #unsubscribe;
  #limits;
  #clients = new Map();
  #players = new Map();
  #occupied = new Map();
  #departed = new Map();
  #offers = new Map();
  #nextOffer = 1;
  #nextRequest = 1;
  #nextName = 2;
  #nextGeneration = 1;
  #floor = null;
  #hostRequest = null;
  #closed = false;
  #generation = 0;
  #working = false;
  #queue = [];
  #queueHead = 0;
  #queuedBytes = 0;
  #continuation = null;
  #history;
  #historyStart = 0;
  #historyCount = 0;
  #historyBytes = 0;
  #completed = new Map();
  #ledgerBytes = 0;

  constructor({ send, now = () => Date.now(), seed = null, maxLog = 5000, limits = {}, onError = () => {} }) {
    if (typeof send !== 'function' || typeof now !== 'function' || typeof onError !== 'function')
      throw refuse('INVALID_PORT');
    if (!counter(maxLog) || maxLog > 100000) throw refuse('INVALID_LOG_LIMIT');
    this.#limits = { ...ROOM_RESOURCE_LIMITS, ...limits };
    for (const [key, value] of Object.entries(this.#limits))
      positive(value, key, key.endsWith('Bytes') ? 64 * 1024 * 1024 : 4096);
    this.#limits = Object.freeze(this.#limits);
    this.#send = send;
    this.#onError = onError;
    this.#now = now;
    this.#seed = typeof seed === 'string' ? seed.slice(0, 1024) : 'room-' + this.#time();
    this.#history = new Array(maxLog);
    this.#authority = new WorldAuthority({ maxLog: 0, now });
    this.#authority.register('join', ({ id, x, y }) => this.#place(id, x, y));
    this.#authority.register('place', ({ id, x, y }) => this.#place(id, x, y));
    this.#authority.register('leave', ({ id }) => ({ id }));
    this.#authority.register('move', ({ id, dx, dy }) => this.#step(id, dx, dy));
    this.#unsubscribe = this.#authority.subscribe('room', (entry) => this.#publish(entry));
  }

  get revision() {
    return this.#authority.revision;
  }
  get floor() {
    return this.#floor;
  }
  get size() {
    return this.#clients.size;
  }
  get idle() {
    return !this.#working && this.#queueHead === this.#queue.length && this.#continuation === null;
  }
  players() {
    return [...this.#players.values()].filter((client) => client.ready).map(({ id, x, y }) => ({ id, x, y }));
  }
  stats() {
    return Object.freeze({
      clients: this.size,
      revision: this.revision,
      queued: this.#queue.length - this.#queueHead,
      queuedBytes: this.#queuedBytes,
      historyEntries: this.#historyCount,
      historyBytes: this.#historyBytes,
      ledgerEntries: this.#completed.size,
      ledgerBytes: this.#ledgerBytes,
      offers: this.#offers.size,
      departed: this.#departed.size,
      closed: this.#closed,
    });
  }

  connect(connection, requestedName) {
    if (this.#closed) throw refuse('ROOM_CLOSED');
    if (typeof connection !== 'string' || !connection || connection.length > 256)
      throw refuse('INVALID_CONNECTION');
    if (this.#clients.has(connection)) this.disconnect(connection);
    if (this.size >= this.#limits.maxClients || this.#players.size >= this.#limits.maxClients)
      throw refuse('ROOM_FULL');
    if (this.#nextGeneration >= Number.MAX_SAFE_INTEGER) throw refuse('SESSION_LIMIT');
    const id = this.#uniqueName(clean(requestedName, LIMITS.nameLength) || '玩家');
    const client = {
      connection,
      id,
      generation: this.#nextGeneration++,
      active: true,
      x: 0,
      y: 0,
      ready: false,
      lastSeq: 0,
      pending: new Map(),
      outcomes: new Map(),
      tokens: LIMITS.actionBurst,
      refilledAt: this.#time(),
      controlTokens: LIMITS.controlBurst,
      controlAt: this.#time(),
      toldUnsupported: false,
      waitingSince: this.#time(),
    };
    this.#clients.set(connection, client);
    this.#players.set(id, client);
    const accepted = this.#run(
      () => {
        this.#deliver(
          client,
          frame('logging', {
            content: '已进入联机房间（' + this.size + ' 名玩家）',
            type: '信息',
            protocol: 2,
          }),
        );
        if (this.#floor) this.#admit(client);
        else if (!this.#hostRequest) this.#askToHost(client);
      },
      { client },
    );
    if (accepted === false) {
      client.active = false;
      this.#clients.delete(connection);
      if (this.#players.get(id) === client) this.#players.delete(id);
      throw refuse('ROOM_BUSY');
    }
    return id;
  }

  disconnect(connection) {
    const client = this.#clients.get(connection);
    if (!client) return false;
    client.active = false;
    this.#clients.delete(connection);
    for (const record of client.outcomes.values()) this.#forget(record);
    client.pending.clear();
    const wasHost = this.#hostRequest?.client === client;
    if (wasHost) this.#hostRequest = null;
    this.#run(
      () => {
        // Connection permission is revoked immediately above; world membership/occupancy is removed
        // in arrival order, so earlier queued moves cannot observe an uncommitted departure.
        if (this.#players.get(client.id) === client) this.#players.delete(client.id);
        if (this.#floor && this.#occupied.get(this.#cell(client.x, client.y)) === client)
          this.#occupied.delete(this.#cell(client.x, client.y));
        for (const [offerId, offer] of this.#offers)
          if (offer.from === client.id || offer.to === client.id) this.#offers.delete(offerId);
        if (client.ready) {
          this.#departed.delete(client.id);
          this.#departed.set(client.id, { x: client.x, y: client.y, at: this.#time() });
          while (this.#departed.size > this.#limits.maxDeparted)
            this.#departed.delete(this.#departed.keys().next().value);
        }
        if (client.ready) this.#submit('leave', { id: client.id });
        if (wasHost) this.#askNextHost();
      },
      { departure: true },
    );
    return true;
  }

  tick() {
    return this.#run(() => {
      const now = this.#time();
      if (this.#hostRequest && now - this.#hostRequest.at > LIMITS.hostTimeoutMs) {
        const late = this.#hostRequest.client;
        this.#hostRequest = null;
        if (this.#current(late)) late.waitingSince = now;
        this.#askNextHost();
      }
      for (const [id, offer] of this.#offers) if (now - offer.at > LIMITS.offerMs) this.#offers.delete(id);
      for (const [id, left] of this.#departed) if (now - left.at > LIMITS.rejoinMs) this.#departed.delete(id);
    });
  }

  message(connection, event, incoming) {
    const client = this.#clients.get(connection);
    if (!this.#current(client)) return false;
    if (
      !['hostFloor', 'requestResync', 'playerRespawn', 'playerAction', 'clientCapabilities'].includes(event)
    )
      return false;
    if (event === 'clientCapabilities') return false; // Default room never offers state-bundle-v1.
    if (event === 'hostFloor' && this.#hostRequest?.client !== client) return false;
    let packet;
    try {
      packet = freezePacket(incoming, {
        maxBytes: event === 'hostFloor' ? this.#limits.maxFloorBytes : this.#limits.maxActionBytes,
      });
    } catch (error) {
      this.#diagnostic(error);
      if (event === 'playerAction') this.#rejectUnparsed(client, incoming, error);
      return false;
    }
    const data = packet.data;
    let record = null;
    if (event === 'playerAction') {
      if (!object(data)) return false;
      if (data.seq !== undefined && (!counter(data.seq) || data.seq === 0)) return false;
      if (data.seq !== undefined) {
        const key = fingerprint(data);
        const previous = client.pending.get(data.seq) ?? client.outcomes.get(data.seq);
        if (previous) {
          if (previous.fingerprint !== key)
            this.#deliver(client, frame('actionRejected', { seq: data.seq, code: 'SEQ_CONFLICT' }));
          else if (previous.outcome) this.#deliver(client, previous.outcome);
          else previous.resend = true;
          return true;
        }
        if (data.seq <= client.lastSeq) {
          this.#deliver(client, frame('actionRejected', { seq: data.seq, code: 'SEQ_EXPIRED' }));
          return false;
        }
        // Seq is monotonic, not necessarily +1: a client-side refused send already spent its number.
        client.lastSeq = data.seq;
        record = { client, seq: data.seq, fingerprint: key, outcome: null, resend: false, bytes: 128 };
        client.pending.set(record.seq, record);
      }
    } else if (!this.#allow(client, true)) return false;
    return this.#run(
      () => {
        if (event === 'hostFloor') return this.#acceptHostFloor(client, data);
        if (!client.ready) {
          if (event === 'playerAction')
            return this.#finish(client, record, 'actionRejected', { code: 'NOT_READY' });
          return false;
        }
        if (event === 'requestResync') return this.#resync(client, data?.fromRevision);
        if (event === 'playerRespawn') {
          if (object(data) && this.#canStand(data.x, data.y, client))
            return this.#submit('place', { id: client.id, x: data.x, y: data.y });
          return false;
        }
        return this.#action(client, data, record);
      },
      {
        client,
        bytes: packet.bytes,
        onFull: () =>
          event === 'playerAction' && this.#finish(client, record, 'actionRejected', { code: 'ROOM_BUSY' }),
      },
    );
  }

  close() {
    if (this.#closed) return;
    this.#closed = true;
    this.#generation++;
    if (this.#continuation !== null) clearImmediate(this.#continuation);
    this.#continuation = null;
    this.#queue.length = 0;
    this.#queueHead = 0;
    this.#queuedBytes = 0;
    this.#unsubscribe?.();
    for (const client of this.#clients.values()) {
      client.active = false;
      client.pending.clear();
      client.outcomes.clear();
    }
    this.#clients.clear();
    this.#players.clear();
    this.#occupied.clear();
    this.#departed.clear();
    this.#offers.clear();
    this.#completed.clear();
    this.#ledgerBytes = 0;
    this.#history.fill(undefined);
    this.#historyCount = this.#historyBytes = 0;
    this.#hostRequest = null;
    this.#floor = null;
  }

  #time() {
    const now = this.#now();
    return Number.isFinite(now) ? now : Date.now();
  }
  #current(client) {
    return !this.#closed && client?.active === true && this.#clients.get(client.connection) === client;
  }
  #diagnostic(error) {
    try {
      this.#onError(error);
    } catch {
      /* A diagnostic port cannot interrupt committed publication. */
    }
  }
  #deliver(client, message) {
    if (!this.#current(client)) return false;
    try {
      const result = this.#send(client.connection, message.event, message.data);
      if (result && typeof result.then === 'function') result.catch((error) => this.#diagnostic(error));
      return result !== false;
    } catch (error) {
      this.#diagnostic(error);
      return false;
    }
  }

  #run(run, { client = null, bytes = 0, onFull = () => {}, departure = false } = {}) {
    if (this.#closed) return false;
    if (this.#working || this.#queueHead < this.#queue.length || this.#continuation !== null) {
      // One reserved departure per bounded world body prevents a full intent queue losing leaves.
      if (
        this.#queue.length - this.#queueHead >=
          this.#limits.maxQueued + (departure ? this.#limits.maxClients : 0) ||
        this.#queuedBytes + bytes > this.#limits.maxQueuedBytes
      ) {
        onFull();
        return false;
      }
      this.#queue.push({ run, client, bytes });
      this.#queuedBytes += bytes;
      return true;
    }
    this.#working = true;
    try {
      return !client || this.#current(client) ? run() : false;
    } finally {
      this.#working = false;
      this.#drain();
    }
  }
  #drain() {
    if (this.#working || this.#closed || this.#continuation !== null) return;
    this.#working = true;
    try {
      let count = 0;
      while (!this.#closed && this.#queueHead < this.#queue.length && count++ < 64) {
        const task = this.#queue[this.#queueHead];
        this.#queue[this.#queueHead++] = null;
        this.#queuedBytes -= task.bytes;
        if (!task.client || this.#current(task.client)) {
          try {
            task.run();
          } catch (error) {
            this.#diagnostic(error);
          }
        }
      }
      if (this.#queueHead === this.#queue.length) {
        this.#queue.length = 0;
        this.#queueHead = 0;
      } else if (this.#queueHead >= 1024) {
        this.#queue = this.#queue.slice(this.#queueHead);
        this.#queueHead = 0;
      }
    } finally {
      this.#working = false;
    }
    if (!this.#closed && this.#queueHead < this.#queue.length) {
      const generation = this.#generation;
      this.#continuation = setImmediate(() => {
        this.#continuation = null;
        if (generation === this.#generation) this.#drain();
      });
    }
  }

  #askToHost(client) {
    if (!this.#current(client) || this.#nextRequest >= Number.MAX_SAFE_INTEGER) return;
    const requestId = this.#nextRequest++;
    this.#hostRequest = { client, requestId, at: this.#time() };
    this.#deliver(client, frame('requestHostFloor', { requestId, 玩家ID: client.id, seed: this.#seed }));
  }
  #askNextHost() {
    let next = null;
    for (const client of this.#clients.values())
      if (!client.ready && (!next || client.waitingSince < next.waitingSince)) next = client;
    if (next && !this.#floor) this.#askToHost(next);
  }
  #acceptHostFloor(client, data) {
    const request = this.#hostRequest;
    if (
      this.#floor ||
      !request ||
      request.client !== client ||
      !object(data) ||
      data.requestId !== request.requestId
    )
      return false;
    const model = decodeFloorModel(data.模型);
    const spot = data.玩家;
    const cells = data.地图数据?.序列化地牢格子;
    if (
      !model ||
      model.size > 512 ||
      !object(data.地图数据) ||
      !Number.isSafeInteger(data.层数) ||
      !Array.isArray(cells) ||
      cells.length !== model.size ||
      !cells.every(
        (row) =>
          Array.isArray(row) &&
          row.length === model.size &&
          row.every((cell) => cell === null || object(cell)),
      ) ||
      !object(spot) ||
      !counter(spot.x) ||
      !counter(spot.y) ||
      spot.x >= model.size ||
      spot.y >= model.size
    ) {
      this.#hostRequest = null;
      client.waitingSince = this.#time();
      this.#deliver(
        client,
        frame('notification', { content: '楼层数据无效，换一名玩家来创建', type: '错误' }),
      );
      this.#askNextHost();
      return false;
    }
    const switches = {
      redBlue: SWITCHES.redBlue.has(data.开关?.redBlue) ? data.开关.redBlue : '红',
      greenPurple: SWITCHES.greenPurple.has(data.开关?.greenPurple) ? data.开关.greenPurple : '绿',
    };
    const monsterCells = new Set();
    const grid = data.地图数据.序列化地牢格子;
    if (Array.isArray(grid))
      for (let y = 0; y < Math.min(grid.length, model.size); y++)
        if (Array.isArray(grid[y]))
          for (let x = 0; x < Math.min(grid[y].length, model.size); x++)
            if (grid[y][x]?.关联怪物索引 !== undefined) monsterCells.add(y * model.size + x);
    this.#floor = Object.freeze({
      层数: data.层数,
      地图数据: data.地图数据,
      model,
      switches: Object.freeze(switches),
      monsterCells,
      start: Object.freeze({ x: spot.x, y: spot.y }),
    });
    this.#hostRequest = null;
    client.ready = true;
    this.#submit('join', { id: client.id, x: spot.x, y: spot.y });
    for (const waiting of this.#clients.values()) if (!waiting.ready) this.#admit(waiting);
    return true;
  }
  #admit(client) {
    if (!this.#current(client)) return false;
    const left = this.#departed.get(client.id);
    this.#departed.delete(client.id);
    const spot =
      (left && this.#canStand(left.x, left.y, client) ? left : null) ??
      this.#nearestFree(left ?? this.#floor.start, client);
    if (!spot) {
      this.#deliver(client, frame('notification', { content: '房间里没有可站立的位置', type: '错误' }));
      return false;
    }
    this.#deliver(
      client,
      frame('initGame', {
        protocol: 2,
        rev: this.revision,
        玩家ID: client.id,
        层数: this.#floor.层数,
        地图数据: this.#floor.地图数据,
        玩家: { x: spot.x, y: spot.y },
      }),
    );
    if (!this.#current(client)) return false;
    client.ready = true;
    return this.#submit('join', { id: client.id, x: spot.x, y: spot.y });
  }

  #cell(x, y) {
    return y * this.#floor.model.size + x;
  }
  #isOccupied(x, y, except) {
    const occupant = this.#occupied.get(this.#cell(x, y));
    return occupant !== undefined && occupant !== except;
  }
  #canStand(x, y, client) {
    const floor = this.#floor;
    if (!floor || !counter(x) || !counter(y) || x >= floor.model.size || y >= floor.model.size) return false;
    const index = this.#cell(x, y);
    return (
      !floor.model.blocked[index] &&
      floor.model.item[index] !== ITEM.BLOCKS &&
      canStep(floor.model, floor.switches, x, y, x, y) &&
      !floor.monsterCells.has(index) &&
      !this.#isOccupied(x, y, client)
    );
  }
  #nearestFree(from, client) {
    const { model, switches } = this.#floor;
    const size = model.size;
    const start =
      counter(from.x) && counter(from.y) && from.x < size && from.y < size ? from : this.#floor.start;
    const seen = new Uint8Array(size * size);
    const queue = new Uint32Array(size * size);
    queue[0] = start.y * size + start.x;
    seen[queue[0]] = 1;
    let tail = 1;
    for (let head = 0; head < tail; head++) {
      const index = queue[head],
        x = index % size,
        y = (index - x) / size;
      if (this.#canStand(x, y, client)) return { x, y };
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if (!(dx || dy) || nx < 0 || ny < 0 || nx >= size || ny >= size || seen[ny * size + nx]) continue;
          if (!canStep(model, switches, x, y, nx, ny)) continue;
          seen[ny * size + nx] = 1;
          queue[tail++] = ny * size + nx;
        }
    }
    return null;
  }
  #place(id, x, y) {
    const client = this.#players.get(id);
    if (!this.#current(client)) throw refuse('GONE');
    if (this.#occupied.get(this.#cell(client.x, client.y)) === client)
      this.#occupied.delete(this.#cell(client.x, client.y));
    client.x = x;
    client.y = y;
    this.#occupied.set(this.#cell(x, y), client);
    return { x, y };
  }
  #step(id, dx, dy) {
    const client = this.#players.get(id);
    if (!this.#current(client)) throw refuse('GONE');
    const { model, switches, monsterCells } = this.#floor;
    const x = client.x + dx,
      y = client.y + dy;
    if (!canStep(model, switches, client.x, client.y, x, y)) throw refuse('BLOCKED');
    if (monsterCells.has(this.#cell(x, y)) || this.#isOccupied(x, y, client)) throw refuse('OCCUPIED');
    return this.#place(id, x, y);
  }
  #submit(type, payload) {
    if (this.revision >= Number.MAX_SAFE_INTEGER)
      return { ok: false, code: 'REVISION_LIMIT', revision: this.revision };
    return this.#authority.submit('room', { type, payload });
  }
  #allow(client, control = false) {
    const now = this.#time();
    const tokenKey = control ? 'controlTokens' : 'tokens',
      clockKey = control ? 'controlAt' : 'refilledAt';
    const burst = control ? LIMITS.controlBurst : LIMITS.actionBurst;
    const rate = control ? LIMITS.controlsPerSecond : LIMITS.actionsPerSecond;
    client[tokenKey] = Math.min(
      burst,
      client[tokenKey] + (Math.max(0, now - client[clockKey]) * rate) / 1000,
    );
    client[clockKey] = now;
    if (client[tokenKey] < 1) return false;
    client[tokenKey] -= 1;
    return true;
  }

  #finish(client, record, event, fields) {
    const data = record ? { seq: record.seq, ...fields } : { seq: null, ...fields };
    const outcome = frame(event, data);
    if (record) {
      client.pending.delete(record.seq);
      if (!this.#current(client)) return false;
      record.outcome = outcome;
      record.bytes += outcome.bytes;
      client.outcomes.set(record.seq, record);
      this.#completed.set(record, record);
      this.#ledgerBytes += record.bytes;
      while (client.outcomes.size > this.#limits.maxLedger)
        this.#forget(client.outcomes.values().next().value);
      while (this.#ledgerBytes > this.#limits.maxLedgerBytes && this.#completed.size)
        this.#forget(this.#completed.keys().next().value);
    }
    this.#deliver(client, outcome);
    return event === 'actionAck';
  }
  #rememberMove(client, record, revision) {
    if (!record || !this.#current(client)) return;
    const resend = record.resend;
    // The first move is acknowledged by its committed selfUpdate; retries receive the same logical ACK.
    record.resend = false;
    const outcome = frame('actionAck', { seq: record.seq, rev: revision });
    client.pending.delete(record.seq);
    record.outcome = outcome;
    record.bytes += outcome.bytes;
    client.outcomes.set(record.seq, record);
    this.#completed.set(record, record);
    this.#ledgerBytes += record.bytes;
    while (client.outcomes.size > this.#limits.maxLedger) this.#forget(client.outcomes.values().next().value);
    while (this.#ledgerBytes > this.#limits.maxLedgerBytes && this.#completed.size)
      this.#forget(this.#completed.keys().next().value);
    if (resend) this.#deliver(client, outcome);
  }
  #forget(record) {
    if (!this.#completed.delete(record)) return;
    if (record.client.outcomes.get(record.seq) === record) record.client.outcomes.delete(record.seq);
    this.#ledgerBytes -= record.bytes;
  }
  #rejectUnparsed(client, incoming, error) {
    // Even a bounded-copy refusal with a valid seq has a stable first outcome; never retry its rules.
    let seq;
    try {
      seq = object(incoming) ? Object.getOwnPropertyDescriptor(incoming, 'seq')?.value : null;
    } catch {
      return;
    }
    if (!counter(seq) || seq === 0) return;
    const previous = client.pending.get(seq) ?? client.outcomes.get(seq);
    if (previous) {
      if (previous.outcome) this.#deliver(client, previous.outcome);
      else previous.resend = true;
      return;
    }
    if (seq <= client.lastSeq) {
      this.#deliver(client, frame('actionRejected', { seq, code: 'SEQ_EXPIRED' }));
      return;
    }
    client.lastSeq = seq;
    const record = { client, seq, fingerprint: 'INVALID_PACKET', outcome: null, resend: false, bytes: 128 };
    client.pending.set(seq, record);
    const code = typeof error?.code === 'string' && error.code.length <= 64 ? error.code : 'INVALID_PAYLOAD';
    this.#finish(client, record, 'actionRejected', { code });
  }
  #action(client, action, record) {
    const reject = (code) => {
      this.#finish(client, record, 'actionRejected', { code });
      if (action.type === 'move') this.#correct(client, record?.seq ?? null);
      return false;
    };
    const ack = () => this.#finish(client, record, 'actionAck', { rev: this.revision });
    if (action.protocol !== undefined && action.protocol !== 2) return reject('INVALID_PROTOCOL');
    if (
      action.ackRev !== undefined &&
      action.ackRev !== null &&
      (!counter(action.ackRev) || action.ackRev > this.revision)
    )
      return reject('INVALID_ACK');
    if (!this.#allow(client)) return reject('RATE_LIMITED');
    const before = this.revision;
    switch (action.type) {
      case 'move': {
        const unit = (value) => value === -1 || value === 0 || value === 1;
        if (!unit(action.dx) || !unit(action.dy) || (!action.dx && !action.dy)) return reject('INVALID');
        const result = this.#submit('move', {
          id: client.id,
          dx: action.dx,
          dy: action.dy,
          seq: record?.seq ?? null,
        });
        if (!result.ok) return reject(result.code);
        this.#rememberMove(client, record, result.revision);
        // ackRev is a replay cursor, never a strict CommandBus expectedRevision.
        if (counter(action.ackRev) && action.ackRev < before && this.#current(client))
          this.#resync(client, action.ackRev);
        return true;
      }
      case 'ping':
        if (
          !counter(action.x) ||
          !counter(action.y) ||
          action.x >= this.#floor.model.size ||
          action.y >= this.#floor.model.size
        )
          return reject('INVALID');
        this.#others(client, 'ping', {
          id: client.id,
          x: action.x,
          y: action.y,
          kind: PING_KINDS.has(action.kind) ? action.kind : 'look',
        });
        return ack();
      case 'emote':
        if (!EMOTES.has(action.emote)) return reject('INVALID');
        this.#others(client, 'emote', { 名称: client.id, emote: action.emote });
        return ack();
      case 'chat': {
        const text = clean(action.text, LIMITS.chatLength);
        if (!text) return reject('EMPTY');
        const message = frame('chat', { id: client.id, 名称: client.id, text });
        for (const other of [...this.#clients.values()]) if (other.ready) this.#deliver(other, message);
        return ack();
      }
      case 'tradeOffer': {
        const target = this.#players.get(action.targetId);
        const items = Array.isArray(action.itemIds)
          ? action.itemIds
              .slice(0, LIMITS.tradeItems)
              .map((item) => clean(item, 40))
              .filter(Boolean)
          : [];
        if (!target || target === client || !target.ready) return reject('NO_TARGET');
        if (!items.length) return reject('INVALID');
        if (this.#offers.size >= this.#limits.maxOffers || this.#nextOffer >= Number.MAX_SAFE_INTEGER)
          return reject('OFFER_LIMIT');
        const offerId = this.#nextOffer++;
        this.#offers.set(offerId, { from: client.id, to: target.id, at: this.#time() });
        this.#deliver(target, frame('tradeRequest', { offerId, 名称: client.id, 物品: items }));
        return ack();
      }
      case 'tradeRespond': {
        if (!counter(action.offerId) || typeof action.accept !== 'boolean') return reject('INVALID');
        const offer = this.#offers.get(action.offerId);
        if (!offer || offer.to !== client.id) return reject('NO_OFFER');
        this.#offers.delete(action.offerId);
        const from = this.#players.get(offer.from);
        if (from)
          this.#deliver(
            from,
            frame('notification', {
              content: escapeHtml(client.id) + ' ' + (action.accept ? '接受' : '拒绝') + '了交易',
              type: '信息',
            }),
          );
        return ack();
      }
      default:
        if (!client.toldUnsupported) {
          client.toldUnsupported = true;
          this.#deliver(
            client,
            frame('notification', {
              content: '默认服务器只同步移动、聊天、标记、表情和交易请求；原生规则须配置规则宿主',
              type: '警告',
            }),
          );
        }
        return reject('UNSUPPORTED');
    }
  }
  #correct(client, seq) {
    const data = { 位置: { x: client.x, y: client.y } };
    if (seq !== null) data.ackSeq = seq;
    this.#deliver(client, frame('selfUpdate', data));
  }
  #others(client, event, data) {
    const message = frame(event, data);
    for (const other of [...this.#clients.values()])
      if (other !== client && other.ready) this.#deliver(other, message);
  }
  #roster() {
    return [...this.#players.values()]
      .filter((client) => client.ready)
      .map(({ id, x, y }) => ({ id, 名称: id, x, y, 生命: 100, 最大生命: 100, 倒地: false }));
  }

  #publish(entry) {
    const clients = [...this.#clients.values()].filter((client) => client.ready);
    const recipients = new Map();
    const rev = entry.revision;
    if (entry.type === 'join' || entry.type === 'leave') {
      const message = frame('roster', { rev, 在线玩家: this.#roster() });
      for (const client of clients) recipients.set(client, Object.freeze([message]));
    } else {
      const { id, seq } = entry.payload,
        { x, y } = entry.result;
      const other = frame('playerMoved', { rev, id, x, y });
      for (const client of clients) {
        if (client.id !== id) recipients.set(client, Object.freeze([other]));
        else {
          const update = { rev, 位置: { x, y } };
          if (entry.type === 'move' && seq !== null) update.ackSeq = seq;
          recipients.set(client, Object.freeze([frame('selfUpdate', update)]));
        }
      }
    }
    const unique = new Set([...recipients.values()].flat());
    const bytes =
      [...unique].reduce((sum, message) => sum + message.bytes, 0) +
      clients.reduce((sum, client) => sum + client.id.length * 3 + 64, 0);
    this.#retain(Object.freeze({ revision: rev, recipients, bytes }));
    // Freeze every receiver's history before an injected send can reenter the room.
    for (const [client, messages] of recipients)
      for (const message of messages) this.#deliver(client, message);
  }
  #retain(entry) {
    if (!this.#history.length || entry.bytes > this.#limits.maxLogBytes) {
      while (this.#historyCount) this.#evictHistory();
      return;
    }
    while (
      this.#historyCount &&
      (this.#historyCount === this.#history.length ||
        this.#historyBytes + entry.bytes > this.#limits.maxLogBytes)
    )
      this.#evictHistory();
    this.#history[(this.#historyStart + this.#historyCount) % this.#history.length] = entry;
    this.#historyCount++;
    this.#historyBytes += entry.bytes;
  }
  #evictHistory() {
    const entry = this.#history[this.#historyStart];
    this.#history[this.#historyStart] = undefined;
    this.#historyStart = (this.#historyStart + 1) % this.#history.length;
    this.#historyCount--;
    this.#historyBytes -= entry.bytes;
  }
  #replay(client, fromRevision) {
    if (!counter(fromRevision) || fromRevision > this.revision) return null;
    if (fromRevision === this.revision) return [];
    let next = fromRevision + 1;
    let bytes = 0;
    const output = [];
    for (let index = 0; index < this.#historyCount; index++) {
      const entry = this.#history[(this.#historyStart + index) % this.#history.length];
      if (entry.revision <= fromRevision) continue;
      const messages = entry.recipients.get(client);
      if (entry.revision !== next++ || !messages) return null;
      for (const message of messages) {
        bytes += message.bytes;
        if (bytes > this.#limits.maxReplayBytes) return null;
        output.push(message);
      }
    }
    return next === this.revision + 1 ? output : null;
  }
  #resync(client, fromRevision) {
    if (!this.#current(client) || !this.#floor) return false;
    const messages = this.#replay(client, fromRevision);
    if (messages) {
      for (const message of messages) this.#deliver(client, message);
      return true;
    }
    const snapshot = frame('floorSwitch', {
      rev: this.revision,
      层数: this.#floor.层数,
      地图数据: this.#floor.地图数据,
      玩家: { x: client.x, y: client.y },
    });
    const roster = frame('roster', { 在线玩家: this.#roster() });
    this.#deliver(client, snapshot);
    this.#deliver(client, roster);
    return true;
  }
  #uniqueName(name) {
    if (!this.#players.has(name)) return name;
    while (this.#nextName < Number.MAX_SAFE_INTEGER) {
      const suffix = '#' + this.#nextName++;
      const candidate = name.slice(0, Math.max(1, LIMITS.nameLength - suffix.length)) + suffix;
      if (!this.#players.has(candidate)) return candidate;
    }
    throw refuse('NAME_LIMIT');
  }
}

function escapeHtml(text) {
  return String(text).replace(
    /[&<>"']/g,
    (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character],
  );
}
