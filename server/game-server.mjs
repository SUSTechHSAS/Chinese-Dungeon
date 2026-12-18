import { createServer } from 'node:http';
import { performance } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { Server } from 'socket.io';
import { GameRoom, freezePacket, ROOM_RESOURCE_LIMITS } from './room.mjs';
import {
  createNativeWorkerRoom,
  nativeStartupPhaseLabel,
  NATIVE_WORKER_DEFAULTS,
  nativeWorkerNativeOptions,
  readNativeWorkerOptions,
} from './native-worker-room.mjs';
import { WorkerCapacityBudget, WorkerStartupQueue, resolveWorkerCapacity } from './worker-capacity.mjs';
import {
  readServerOptionRecord,
  readServerArguments,
  readGameServerAuth,
  NATIVE_HOST_LIMIT_NAMES,
} from './server-options.mjs';
import { normalizeGameSetup, dailyChallengeSeed, PROFESSIONS } from '../src/features/network/game-setup.js';
import { PROFESSION_SELECTION_CAPABILITY } from '../src/features/network/character-creation.js';
import { inspectCustomMapFile } from './custom-map.mjs';
import { isCustomMapSummary } from '../src/features/network/custom-map.js';
import {
  cleanPlayerName,
  playerBirthName,
  NAME_RESUME_CAPABILITY,
} from '../src/features/network/player-identity.js';
import { readSessionError } from '../src/features/network/session-errors.js';
import { ServerSessionRegistry, SESSION_RESUME_MARKER } from './session-registry.mjs';
import { CheckpointCoordinator } from './checkpoint-coordinator.mjs';
import {
  RoomWorkBudget,
  TransportBufferBudget,
  trackTransportBuffer,
  socketIoPacketNamespace,
} from './resource-budget.mjs';
import { createRecoveryStore } from './checkpoint-store.mjs';
import { RECOVERY_MANIFEST_KEY, serializeRecoveryManifest, readRecoveryPlan } from './recovery-data.mjs';

const ROOM_NAME = /^\/[\w-]{0,40}$/;
export const SERVER_RESOURCE_LIMITS = Object.freeze({
  maxRooms: 16,
  maxConnections: 256,
  maxSessions: 256,
  resumeGraceMs: 30_000,
  maxConnectionsPerRoom: 64,
  maxHttpSockets: 512,
  maxPendingTasks: 2048,
  maxPendingBytes: 64 * 1024 * 1024,
  maxPendingTasksPerRoom: 512,
  maxPendingBytesPerRoom: 32 * 1024 * 1024,
  maxTasksPerConnection: 128,
  maxInboundBytes: 16 * 1024 * 1024,
  maxBufferedPackets: 256,
  maxBufferedBytes: 32 * 1024 * 1024,
  maxBufferedBytesTotal: 64 * 1024 * 1024,
  maxBufferedBytesPerRoom: 32 * 1024 * 1024,
  ingressPerSecond: 200,
  ingressBurst: 400,
  idleRoomMs: 10 * 60_000,
  closeTimeoutMs: 5000,
});
function refuse(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}
function isAllowedClientOrigin(origin, requestHost) {
  if (origin === undefined) return true;
  if (typeof origin !== 'string') return false;
  try {
    const url = new URL(origin);
    if (!['http:', 'https:'].includes(url.protocol)) return false;
    const hostname = url.hostname.toLowerCase();
    if (['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return true;
    if (typeof requestHost !== 'string') return false;
    return new URL('http://' + requestHost).hostname.toLowerCase() === hostname;
  } catch {
    return false;
  }
}
function positive(value, name, maximum = 64 * 1024 * 1024) {
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) throw refuse('INVALID_' + name);
  return value;
}
export function readServerResourceLimits(value = {}) {
  const resources = {
    ...SERVER_RESOURCE_LIMITS,
    ...readServerOptionRecord(value, Object.keys(SERVER_RESOURCE_LIMITS), 'INVALID_SERVER_RESOURCE_LIMITS'),
  };
  for (const [key, amount] of Object.entries(resources))
    positive(
      amount,
      key,
      key.includes('Bytes') ? 64 * 1024 * 1024 : key.endsWith('Ms') ? 2147483647 : 100000,
    );
  if (resources.maxRooms > 4096 || resources.maxConnectionsPerRoom > 4096) throw refuse('INVALID_ROOM_LIMIT');
  if (resources.closeTimeoutMs > 60000) throw refuse('INVALID_CLOSE_TIMEOUT');
  if (resources.resumeGraceMs > 600000) throw refuse('INVALID_RESUME_GRACE');
  return Object.freeze(resources);
}
function reportSafely(onError, error) {
  try {
    onError(error);
  } catch {
    /* Diagnostics are not lifecycle authority. */
  }
}
function deadline(promise, timeoutMs) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
    timer.unref?.();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** One bounded deadline queue, including in-flight async jobs; zero latency keeps the direct path. */
export class BoundedDeliveryQueue {
  #latency;
  #now;
  #timers;
  #maxTasks;
  #maxBytes;
  #onError;
  #budget;
  #head = null;
  #tail = null;
  #owners = new Map();
  #count = 0;
  #bytes = 0;
  #timer = null;
  #token = 0;
  #closed = false;
  #waiters = [];

  constructor({
    latency = 0,
    now = () => performance.now(),
    timers = { setTimeout, clearTimeout },
    maxTasks = 2048,
    maxBytes = 64 * 1024 * 1024,
    budget = null,
    onError = () => {},
  } = {}) {
    if (!Number.isSafeInteger(latency) || latency < 0 || latency > 60000) throw refuse('INVALID_LATENCY');
    if (
      typeof now !== 'function' ||
      typeof timers.setTimeout !== 'function' ||
      typeof timers.clearTimeout !== 'function' ||
      typeof onError !== 'function'
    )
      throw refuse('INVALID_PORT');
    this.#latency = latency;
    this.#now = now;
    this.#timers = timers;
    this.#maxTasks = positive(maxTasks, 'TASK_LIMIT', 100000);
    this.#maxBytes = positive(maxBytes, 'BYTE_LIMIT');
    if (budget !== null && !(budget instanceof RoomWorkBudget)) throw refuse('INVALID_DELIVERY_BUDGET');
    this.#budget = budget;
    this.#onError = onError;
  }
  get size() {
    return this.#count;
  }
  get bytes() {
    return this.#bytes;
  }
  ownerCount(owner) {
    return this.#owners.get(owner)?.size ?? 0;
  }
  stats() {
    return Object.freeze({ tasks: this.#count, bytes: this.#bytes, closed: this.#closed });
  }
  async idle() {
    while (this.#count) await new Promise((resolve) => this.#waiters.push(resolve));
  }

  schedule(owner, run, { bytes = 0 } = {}) {
    if (this.#closed || owner?.active === false || typeof run !== 'function') return false;
    if (
      !Number.isSafeInteger(bytes) ||
      bytes < 0 ||
      this.#count >= this.#maxTasks ||
      this.#bytes + bytes > this.#maxBytes
    )
      return false;
    const value = this.#now();
    const lease = this.#budget?.reserve(owner?.resourceScope ?? null, { bytes });
    if (this.#budget && !lease) return false;
    const task = {
      owner,
      run,
      bytes,
      at: (Number.isFinite(value) ? value : performance.now()) + this.#latency,
      previous: null,
      next: null,
      queued: false,
      running: false,
      cancelled: false,
      finished: false,
      lease,
    };
    let owned = this.#owners.get(owner);
    if (!owned) this.#owners.set(owner, (owned = new Set()));
    owned.add(task);
    this.#count++;
    this.#bytes += bytes;
    if (this.#latency === 0 && this.#head === null) this.#execute(task);
    else {
      task.queued = true;
      task.previous = this.#tail;
      if (this.#tail) this.#tail.next = task;
      else this.#head = task;
      this.#tail = task;
      this.#arm();
    }
    return true;
  }
  cancel(owner) {
    for (const task of [...(this.#owners.get(owner) ?? [])]) {
      task.cancelled = true;
      if (task.queued) {
        this.#unlink(task);
        this.#finish(task);
      }
      // A running Promise still occupies its bounded slot until it actually settles.
    }
    this.#clearTimer();
    this.#arm();
  }
  close() {
    if (this.#closed) return;
    this.#closed = true;
    this.#clearTimer();
    for (const owner of [...this.#owners.keys()]) this.cancel(owner);
  }
  #unlink(task) {
    if (!task.queued) return;
    if (task.previous) task.previous.next = task.next;
    else this.#head = task.next;
    if (task.next) task.next.previous = task.previous;
    else this.#tail = task.previous;
    task.previous = task.next = null;
    task.queued = false;
  }
  #finish(task) {
    if (task.finished) return;
    task.finished = true;
    this.#owners.get(task.owner)?.delete(task);
    if (!this.#owners.get(task.owner)?.size) this.#owners.delete(task.owner);
    this.#count--;
    this.#bytes -= task.bytes;
    if (task.lease) this.#budget.release(task.lease);
    task.run = null;
    if (!this.#count) for (const resolve of this.#waiters.splice(0)) resolve();
  }
  #execute(task) {
    if (this.#closed || task.cancelled || task.owner?.active === false) return this.#finish(task);
    task.running = true;
    let result;
    try {
      result = task.run();
    } catch (error) {
      reportSafely(this.#onError, error);
      this.#finish(task);
      return;
    }
    try {
      if (result && typeof result.then === 'function') {
        Promise.resolve(result).then(
          () => this.#finish(task),
          (error) => {
            reportSafely(this.#onError, error);
            this.#finish(task);
          },
        );
      } else this.#finish(task);
    } catch (error) {
      reportSafely(this.#onError, error);
      this.#finish(task);
    }
  }
  #clearTimer() {
    this.#token++;
    if (this.#timer !== null) this.#timers.clearTimeout(this.#timer);
    this.#timer = null;
  }
  #arm() {
    if (this.#closed || this.#timer !== null || !this.#head) return;
    const token = this.#token;
    const value = this.#now();
    const now = Number.isFinite(value) ? value : performance.now();
    this.#timer = this.#timers.setTimeout(
      () => {
        if (token !== this.#token || this.#closed) return;
        this.#timer = null;
        const value = this.#now();
        const now = Number.isFinite(value) ? value : performance.now();
        let count = 0;
        while (!this.#closed && this.#head && this.#head.at <= now && count++ < 64) {
          const task = this.#head;
          this.#unlink(task);
          this.#execute(task);
        }
        this.#arm();
      },
      Math.max(1, this.#head.at - now),
    );
  }
}

/** Trusted room factories, one pending creation per namespace, generation-owned and capped. */
export class ServerRoomRegistry {
  #factory;
  #validateRoom;
  #createContext;
  #maxRooms;
  #maxConnectionsPerRoom;
  #idleMs;
  #closeTimeout;
  #now;
  #onError;
  #onRetire;
  #reserveWorker;
  #entries = new Map();
  #retiring = new Map();
  #owned = new WeakMap();
  #disposed = new WeakMap();
  #nextGeneration = 1;
  #closed = false;
  #closing = null;
  #paused = false;

  constructor({
    roomFactory,
    validateRoom = () => true,
    createContext = () => ({}),
    maxRooms = 16,
    maxConnectionsPerRoom = 64,
    idleRoomMs = 10 * 60_000,
    closeTimeoutMs = 5000,
    now = () => Date.now(),
    onError = () => {},
    onRetire = () => {},
    reserveWorker = null,
  }) {
    if (
      typeof roomFactory !== 'function' ||
      typeof validateRoom !== 'function' ||
      typeof createContext !== 'function' ||
      typeof now !== 'function' ||
      typeof onError !== 'function' ||
      typeof onRetire !== 'function' ||
      (reserveWorker !== null && typeof reserveWorker !== 'function')
    )
      throw refuse('INVALID_PORT');
    this.#factory = roomFactory;
    this.#validateRoom = validateRoom;
    this.#createContext = createContext;
    this.#maxRooms = positive(maxRooms, 'ROOM_LIMIT', 4096);
    this.#maxConnectionsPerRoom = positive(maxConnectionsPerRoom, 'ROOM_CONNECTION_LIMIT', 4096);
    this.#idleMs = positive(idleRoomMs, 'IDLE_TIMEOUT', 2147483647);
    this.#closeTimeout = positive(closeTimeoutMs, 'CLOSE_TIMEOUT', 60000);
    this.#now = now;
    this.#onError = onError;
    this.#onRetire = onRetire;
    this.#reserveWorker = reserveWorker;
  }
  current(name, generation) {
    const entry = this.#entries.get(name);
    return !this.#closed && entry?.active === true && entry.generation === generation;
  }
  async activeRoom(name, generation) {
    const entry = this.#entries.get(name);
    if (!this.current(name, generation)) throw refuse('ROOM_CLOSED');
    const room = await entry.ready;
    if (
      !this.current(name, generation) ||
      (await this.#checkClosed(entry)) ||
      !this.current(name, generation)
    )
      throw refuse('ROOM_CLOSED');
    return room;
  }
  room(name = '/') {
    return this.#entries.get(name)?.room ?? null;
  }
  has(name) {
    return this.#entries.has(name);
  }
  /** Operator-owned imported worlds stay loaded even before their first player connects. */
  retain(name, generation) {
    if (!this.current(name, generation)) return false;
    this.#entries.get(name).retained = true;
    return true;
  }
  retire(name, generation, code = 'ROOM_CLOSED') {
    if (!this.current(name, generation)) return false;
    this.#remove(this.#entries.get(name), code);
    return true;
  }
  pause(value) {
    this.#paused = value === true;
  }
  async checkpointRooms() {
    if (!this.#paused || this.#closed || this.#retiring.size) throw refuse('CHECKPOINT_UNSETTLED');
    const entries = [...this.#entries.values()];
    await Promise.all(
      entries.map(async (entry) => {
        await entry.ready;
        await Promise.all(
          [entry.tickTask, entry.idleTask, entry.checkingClosed].filter(
            (value) => value && typeof value.then === 'function',
          ),
        );
      }),
    );
    if (
      this.#closed ||
      this.#retiring.size ||
      entries.length !== this.#entries.size ||
      entries.some((entry) => !this.current(entry.name, entry.generation) || entry.room?.closed)
    )
      throw refuse('CHECKPOINT_UNSETTLED');
    return Object.freeze(
      entries.map(({ name, generation, room }) => Object.freeze({ name, generation, room })),
    );
  }
  stats() {
    const held = [...this.#entries.values(), ...this.#retiring.keys()];
    return Object.freeze({
      rooms: this.#entries.size,
      retiringRooms: this.#retiring.size,
      references: held.reduce((sum, entry) => sum + entry.references, 0),
      pendingFactories: held.filter((entry) => !entry.room).length,
      closed: this.#closed,
    });
  }

  acquire(name, gameSetup = null) {
    if (this.#closed) throw refuse('SERVER_CLOSED');
    if (typeof name !== 'string' || !ROOM_NAME.test(name)) throw refuse('INVALID_ROOM');
    // The admission owns a detached, frozen scalar record before reserving a Worker.
    // Existing generations never adopt a later connection's different valid intent.
    const requestedSetup = normalizeGameSetup(gameSetup);
    if (requestedSetup?.dailyChallenge && requestedSetup.seed === null) throw refuse('INVALID_GAME_SETUP');
    let entry = this.#entries.get(name);
    if (entry?.room) {
      this.#checkClosed(entry);
      // A retirement notification may synchronously acquire a replacement generation.
      entry = this.#entries.get(name);
    }
    if (this.#closed) throw refuse('SERVER_CLOSED');
    if (!entry) {
      if (this.#entries.size + this.#retiring.size >= this.#maxRooms) throw refuse('ROOM_LIMIT');
      if (this.#nextGeneration >= Number.MAX_SAFE_INTEGER) throw refuse('GENERATION_LIMIT');
      // The reservation precedes even a queued factory; closing generations keep their own lease.
      const workerLease = this.#reserveWorker?.() ?? null;
      entry = {
        name,
        generation: this.#nextGeneration++,
        active: true,
        references: 0,
        retained: false,
        idleSince: null,
        room: null,
        ready: null,
        ticking: false,
        checkingIdle: false,
        checkingClosed: null,
        tickTask: null,
        idleTask: null,
        workerLease,
        gameSetup: requestedSetup,
        context: null,
      };
      this.#entries.set(name, entry);
      // Defer invocation one microtask so a reentrant factory sees this very same ready Promise.
      entry.ready = Promise.resolve()
        .then(() => {
          const context = Object.freeze({
            gameSetup: entry.gameSetup,
            ...this.#createContext(name, entry.generation, entry.gameSetup),
            ...(entry.workerLease ? { workerLease: entry.workerLease } : {}),
            name,
            roomId: name,
            generation: entry.generation,
          });
          entry.context = context;
          return this.#factory(context);
        })
        .then(async (room) => {
          if (
            !room ||
            typeof room !== 'object' ||
            typeof room.connect !== 'function' ||
            typeof room.disconnect !== 'function' ||
            typeof room.message !== 'function'
          ) {
            if (room && typeof room === 'object' && !this.#owned.has(room)) await this.#dispose(room);
            throw refuse('INVALID_ROOM_FACTORY');
          }
          const previous = this.#owned.get(room);
          if (previous && previous !== entry) throw refuse('ROOM_FACTORY_REUSED_INSTANCE');
          // Reserve synchronously before asynchronous brand checks. Two concurrent
          // namespaces must not both adopt (or retire) the same candidate.
          this.#owned.set(room, entry);
          try {
            if ((await this.#validateRoom(room, entry.context)) !== true)
              throw refuse('INVALID_ROOM_FACTORY');
          } catch (error) {
            // Validate only fresh candidates. A reused live instance above must never
            // be disposed by another namespace's failed factory/admission.
            if (!previous && this.#owned.get(room) === entry) await this.#dispose(room);
            throw error;
          }
          if (!this.current(name, entry.generation)) {
            await this.#dispose(room);
            throw refuse('ROOM_CLOSED');
          }
          entry.room = room;
          if ((await this.#checkClosed(entry)) || !this.current(name, entry.generation))
            throw refuse('ROOM_CLOSED');
          return room;
        })
        .catch((error) => {
          // A queued/cancelled birth never spawned. A starting/running/closing thread owns its
          // lease until its actual exit, even when a late factory result is rejected here.
          if (entry.workerLease?.phase === 'queued') entry.workerLease.release();
          this.#remove(entry, error?.code ?? 'ROOM_ERROR');
          reportSafely(this.#onError, error);
          throw error;
        });
      entry.ready.catch(() => {});
    }
    if (entry.references >= this.#maxConnectionsPerRoom) throw refuse('ROOM_FULL');
    entry.references++;
    entry.idleSince = null;
    let released = false;
    return Object.freeze({
      name,
      generation: entry.generation,
      ready: entry.ready,
      release: () => {
        if (released) return;
        released = true;
        entry.references = Math.max(0, entry.references - 1);
        if (!entry.references) entry.idleSince = this.#now();
      },
    });
  }

  #checkClosed(entry) {
    if (!this.current(entry.name, entry.generation)) return true;
    if (!entry.room) return false;
    try {
      if (entry.room.closed === true) {
        this.#remove(entry);
        return true;
      }
      if (entry.checkingClosed) return entry.checkingClosed;
      const read = entry.room.stats;
      const snapshot = typeof read === 'function' ? read.call(entry.room) : read;
      if (snapshot && typeof snapshot.then === 'function') {
        const checking = Promise.resolve(snapshot)
          .then((value) => {
            const closed = value?.closed === true;
            if (closed) this.#remove(entry);
            return closed;
          })
          .catch((error) => {
            this.#remove(entry, 'ROOM_ERROR');
            reportSafely(this.#onError, error);
            return true;
          })
          .finally(() => {
            if (entry.checkingClosed === checking) entry.checkingClosed = null;
          });
        entry.checkingClosed = checking;
        return checking;
      }
      const closed = snapshot?.closed === true;
      if (closed) this.#remove(entry);
      return closed;
    } catch (error) {
      this.#remove(entry, 'ROOM_ERROR');
      reportSafely(this.#onError, error);
      return true;
    }
  }

  tick() {
    if (this.#closed || this.#paused) return;
    const now = this.#now();
    for (const entry of [...this.#entries.values()]) {
      const closed = this.#checkClosed(entry);
      if (closed === true || !this.current(entry.name, entry.generation)) continue;
      if (entry.room && !entry.ticking && typeof entry.room.tick === 'function') {
        entry.ticking = true;
        entry.tickTask = Promise.resolve(closed)
          .then(
            (isClosed) =>
              !this.#paused && !isClosed && this.current(entry.name, entry.generation) && entry.room.tick(),
          )
          .catch((error) => reportSafely(this.#onError, error))
          .then(() => this.current(entry.name, entry.generation) && this.#checkClosed(entry))
          .finally(() => {
            entry.ticking = false;
            entry.tickTask = null;
          });
      }
      if (
        entry.retained ||
        entry.references ||
        entry.idleSince === null ||
        now - entry.idleSince < this.#idleMs
      )
        continue;
      if (!entry.room) {
        this.#remove(entry, 'ROOM_IDLE');
        continue;
      }
      if (entry.checkingIdle) continue;
      entry.checkingIdle = true;
      entry.idleTask = Promise.resolve()
        .then(() => (typeof entry.room.idle === 'function' ? entry.room.idle() : entry.room.idle))
        .then((idle) => {
          if (
            idle !== false &&
            !this.#paused &&
            this.current(entry.name, entry.generation) &&
            !entry.references &&
            !entry.retained &&
            this.#now() - entry.idleSince >= this.#idleMs
          )
            this.#remove(entry, 'ROOM_IDLE');
        })
        .catch((error) => reportSafely(this.#onError, error))
        .finally(() => {
          entry.checkingIdle = false;
          entry.idleTask = null;
        });
    }
  }
  #remove(entry, code = 'ROOM_CLOSED') {
    if (this.#entries.get(entry.name) !== entry) return;
    this.#entries.delete(entry.name);
    entry.active = false;
    // Retiring work keeps its slot until actual settlement, never merely until a deadline.
    const retired = Promise.resolve()
      .then(() =>
        entry.room
          ? this.#dispose(entry.room)
          : entry.ready.then(
              (room) => this.#dispose(room),
              () => undefined,
            ),
      )
      .finally(() => {
        if (this.#retiring.get(entry) === retired) this.#retiring.delete(entry);
      });
    this.#retiring.set(entry, retired);
    try {
      this.#onRetire(entry.name, entry.generation, code);
    } catch (error) {
      reportSafely(this.#onError, error);
    }
  }
  #dispose(room) {
    if (this.#disposed.has(room)) return this.#disposed.get(room);
    // Cache before invoking a possibly reentrant asynchronous close.
    const disposed = Promise.resolve()
      .then(() =>
        typeof room.close === 'function'
          ? room.close()
          : typeof room.idle === 'function'
            ? room.idle()
            : undefined,
      )
      .catch((error) => reportSafely(this.#onError, error));
    this.#disposed.set(room, disposed);
    return disposed;
  }
  close() {
    if (this.#closing) return this.#closing;
    this.#closed = true;
    this.#closing = deadline(
      Promise.resolve().then(() => {
        for (const entry of [...this.#entries.values()]) this.#remove(entry, 'SERVER_CLOSED');
        return Promise.allSettled([...this.#retiring.values()]);
      }),
      this.#closeTimeout,
    );
    return this.#closing;
  }
}

/**
 * Bounded Socket.IO transport. The default engine owns a native world in a room worker;
 * the movement-only reference engine remains an explicit compatibility option.
 * Persistent-name mode is explicitly password-free and intended for trusted local peers.
 * Other servers retain bearer-only resume. No client can select a factory or saved world.
 */
export async function startGameServer(options = {}) {
  let {
    port = 3000,
    host = '0.0.0.0',
    latency = 0,
    pingIntervalMs = 10_000,
    pingTimeoutMs = 30_000,
    seed = null,
    log = () => {},
    roomFactory = null,
    trustedNativeRoomFactory = null,
    engine = 'native',
    nativeOptions = {},
    workerLimits = {},
    machineLimits = {},
    limits = {},
    roomLimits = {},
    maxLog = 5000,
    checkpointDirectory = null,
    recoveryCheckpointId = null,
    checkpointOnExit = false,
    persistentNames = false,
    customMapFile = null,
    customMapRoom = null,
    managedGameSetup = null,
    managedWorldId = null,
    requireProfessionSelection = false,
  } = readServerOptionRecord(options, [
    'port',
    'host',
    'latency',
    'pingIntervalMs',
    'pingTimeoutMs',
    'seed',
    'log',
    'roomFactory',
    'trustedNativeRoomFactory',
    'engine',
    'nativeOptions',
    'workerLimits',
    'machineLimits',
    'limits',
    'roomLimits',
    'maxLog',
    'checkpointDirectory',
    'recoveryCheckpointId',
    'checkpointOnExit',
    'persistentNames',
    'customMapFile',
    'customMapRoom',
    'managedGameSetup',
    'managedWorldId',
    'requireProfessionSelection',
  ]);
  if (
    !Number.isSafeInteger(port) ||
    port < 0 ||
    port > 65535 ||
    !Number.isSafeInteger(latency) ||
    latency < 0 ||
    latency > 60000 ||
    !Number.isSafeInteger(pingIntervalMs) ||
    pingIntervalMs < 100 ||
    pingIntervalMs > 120000 ||
    !Number.isSafeInteger(pingTimeoutMs) ||
    pingTimeoutMs < 100 ||
    pingTimeoutMs > 120000 ||
    typeof host !== 'string' ||
    !host ||
    host.length > 512 ||
    (seed !== null && (typeof seed !== 'string' || seed.length > 1024)) ||
    (engine === 'native' && seed !== null && (!seed.trim() || seed.length > 128 || seed.includes('\0'))) ||
    typeof log !== 'function' ||
    !Number.isSafeInteger(maxLog) ||
    maxLog < 0 ||
    maxLog > 100000 ||
    (roomFactory !== null && typeof roomFactory !== 'function') ||
    (trustedNativeRoomFactory !== null && typeof trustedNativeRoomFactory !== 'function') ||
    !['native', 'reference'].includes(engine) ||
    !nativeOptions ||
    typeof nativeOptions !== 'object' ||
    Array.isArray(nativeOptions) ||
    !workerLimits ||
    typeof workerLimits !== 'object' ||
    Array.isArray(workerLimits) ||
    (checkpointDirectory !== null &&
      (typeof checkpointDirectory !== 'string' ||
        !checkpointDirectory ||
        checkpointDirectory.length > 4096 ||
        checkpointDirectory.includes('\0'))) ||
    (recoveryCheckpointId !== null && typeof recoveryCheckpointId !== 'string') ||
    typeof checkpointOnExit !== 'boolean' ||
    typeof persistentNames !== 'boolean' ||
    (persistentNames && (engine !== 'native' || roomFactory !== null))
  )
    throw refuse('INVALID_SERVER_OPTIONS');
  const resources = readServerResourceLimits(limits);
  managedGameSetup = normalizeGameSetup(
    managedGameSetup,
    recoveryCheckpointId ? {} : { dailySeed: dailyChallengeSeed() },
  );
  if (
    typeof requireProfessionSelection !== 'boolean' ||
    (managedWorldId !== null &&
      (typeof managedWorldId !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(managedWorldId)))
  )
    throw refuse('INVALID_SERVER_OPTIONS');
  let maintenance = false;
  const builtInWorkers = engine === 'native' && roomFactory === null && trustedNativeRoomFactory === null;
  if (
    (customMapFile !== null &&
      (typeof customMapFile !== 'string' ||
        !customMapFile.trim() ||
        customMapFile.length > 4096 ||
        customMapFile.includes('\0') ||
        !builtInWorkers)) ||
    (customMapRoom !== null &&
      (customMapFile === null || typeof customMapRoom !== 'string' || !/^\/[\w-]{1,40}$/.test(customMapRoom)))
  )
    throw refuse('CUSTOM_MAP_INVALID_OPTIONS');
  const suppliedWorker = readServerOptionRecord(
    workerLimits,
    [...Object.keys(NATIVE_WORKER_DEFAULTS), 'resourceLimits'],
    'INVALID_WORKER_OPTION',
  );
  let workerOptions = readNativeWorkerOptions({ ...suppliedWorker, nativeOptions });
  const suppliedMachine = readServerOptionRecord(
    machineLimits,
    ['maxWorkers', 'maxStartingWorkers', 'memoryBudgetMb', 'workerOverheadMb', 'parentReserveMb'],
    'INVALID_WORKER_CAPACITY',
  );
  if (!builtInWorkers && Object.keys(suppliedMachine).length)
    throw refuse('WORKER_CAPACITY_REQUIRES_NATIVE_WORKERS');
  const capacityProfile = builtInWorkers
    ? resolveWorkerCapacity({
        maxRooms: resources.maxRooms,
        resourceLimits: workerOptions.resourceLimits,
        machineLimits: suppliedMachine,
      })
    : null;
  const workerCapacity = builtInWorkers ? new WorkerCapacityBudget(capacityProfile) : null;
  const workerStartups = builtInWorkers
    ? new WorkerStartupQueue({
        maxConcurrent: capacityProfile.maxStartingWorkers,
        maxQueued: capacityProfile.effectiveWorkers,
      })
    : null;
  if (
    !roomLimits ||
    typeof roomLimits !== 'object' ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(roomLimits))
  )
    throw refuse('INVALID_ROOM_LIMITS');
  if (roomFactory === null) {
    roomLimits = readServerOptionRecord(
      roomLimits,
      engine === 'native' ? NATIVE_HOST_LIMIT_NAMES : Object.keys(ROOM_RESOURCE_LIMITS),
      'INVALID_ROOM_LIMITS',
    );
    for (const [key, amount] of Object.entries(roomLimits))
      positive(amount, key, key.endsWith('Bytes') ? 64 * 1024 * 1024 : engine === 'native' ? 100000 : 4096);
  }
  roomLimits = freezePacket(roomLimits, {
    maxBytes: workerOptions.maxConfigBytes,
    maxNodes: 4096,
    maxDepth: 16,
  }).data;
  if ((recoveryCheckpointId !== null || checkpointOnExit) && checkpointDirectory === null)
    throw refuse('CHECKPOINT_DIRECTORY_REQUIRED');
  if (
    trustedNativeRoomFactory !== null &&
    (roomFactory !== null || engine !== 'native' || recoveryCheckpointId !== null)
  )
    throw refuse('INVALID_TRUSTED_NATIVE_FACTORY');
  if (checkpointDirectory !== null && (roomFactory !== null || engine !== 'native'))
    throw refuse('CHECKPOINT_REQUIRES_NATIVE_WORKERS');
  // Worker failure also rejects the registry's ready promise with the same error.
  const reported = new WeakSet();
  const onError = (error) => {
    if (error instanceof Error) {
      if (reported.has(error)) return;
      reported.add(error);
    }
    const phase = nativeStartupPhaseLabel(error?.startupPhase) ? ' (phase ' + error.startupPhase + ')' : '';
    reportSafely(log, 'server: ' + (error?.code ?? error?.message ?? 'ERROR') + phase);
  };
  let checkpointStore = null,
    recovered = null;
  const recoveryEntries = new Map();
  if (checkpointDirectory !== null) {
    checkpointStore = await createRecoveryStore({ directory: checkpointDirectory });
    try {
      if (recoveryCheckpointId !== null) {
        recovered = await checkpointStore.read(
          { roomKey: RECOVERY_MANIFEST_KEY, id: recoveryCheckpointId },
          { parsed: true },
        );
        // A saved name-based identity policy survives every later operator restart.
        if (recovered.persistentNames === true) persistentNames = true;
        if (
          recovered.rooms.length > resources.maxRooms ||
          (workerCapacity !== null && recovered.rooms.length > capacityProfile.effectiveWorkers) ||
          recovered.sessions.length > resources.maxSessions ||
          new Set(['/', ...recovered.rooms.map(({ namespace }) => namespace)]).size > resources.maxRooms
        )
          throw refuse('RECOVERY_RESOURCE_LIMIT');
        const suppliedNativeOptions = nativeWorkerNativeOptions(nativeOptions),
          runtimeOptions = new Set(['turnMode', 'tickIntervalMs']),
          sameFixedOptions = (supplied, stored) =>
            Object.keys(supplied)
              .filter((key) => !runtimeOptions.has(key))
              .every((key) => JSON.stringify(supplied[key]) === JSON.stringify(stored[key]));
        if (
          (seed !== null && seed !== recovered.seed) ||
          !sameFixedOptions(suppliedNativeOptions, recovered.nativeOptions) ||
          Object.keys(roomLimits).some(
            (key) => JSON.stringify(roomLimits[key]) !== JSON.stringify(recovered.roomLimits[key]),
          )
        )
          throw refuse('RECOVERY_CONFIGURATION_MISMATCH');
        nativeOptions = nativeWorkerNativeOptions({
          ...recovered.nativeOptions,
          // Runtime cadence is intentionally adjustable across a cold server restart; the
          // saved native world and RNG remain untouched when adopting the new cadence.
          turnMode: suppliedNativeOptions.turnMode ?? 'realtime',
          tickIntervalMs:
            suppliedNativeOptions.tickIntervalMs ?? recovered.nativeOptions.tickIntervalMs ?? 350,
        });
        workerOptions = readNativeWorkerOptions({ ...suppliedWorker, nativeOptions });
        roomLimits = recovered.roomLimits;
        seed = recovered.seed;
        for (const entry of recovered.rooms) {
          if (entry.count > resources.maxConnectionsPerRoom) throw refuse('RECOVERY_RESOURCE_LIMIT');
          const bindings = recovered.sessions
            .filter(({ namespace }) => namespace === entry.namespace)
            .map(({ connection, playerId }) => ({ connection, actorId: playerId }));
          recoveryEntries.set(entry.namespace, {
            recovery: { directory: checkpointDirectory, roomKey: entry.namespace, checkpointId: entry.id },
            recoveryPlan: readRecoveryPlan({
              checkpointId: recovered.checkpointId,
              namespace: entry.namespace,
              revision: entry.revision,
              bindingDigest: entry.bindingDigest,
              count: entry.count,
              bindings,
            }),
          });
        }
      }
    } catch (error) {
      await checkpointStore.close();
      throw error;
    }
  }
  const owners = new Map();
  const httpSockets = new Set();
  const pollingTransports = new Set();
  const transportWebSockets = new Set();
  const transportBuffers = new WeakMap();
  const namespaceWorkScopes = new Map();
  const pendingHandshakes = new Map();
  const handshakeFailures = { total: 0, counts: {}, last: null };
  let lastHandshakeLogAt = -Infinity;
  const namespaceReservations = new Set(['/']);
  const namespaceObjects = new Map();
  const customMapSources = new Map(),
    customMapRooms = new Map();
  let importingMap = null;
  let closing = false;
  let starting = true,
    stopRequested = false,
    saving = null,
    lastCheckpointId = recoveryCheckpointId;
  let closePromise = null;
  let registry;
  const workBudget = new RoomWorkBudget({
    maxTasks: resources.maxPendingTasks,
    maxBytes: resources.maxPendingBytes,
    maxTasksPerRoom: Math.min(resources.maxPendingTasksPerRoom, resources.maxPendingTasks),
    maxBytesPerRoom: Math.min(resources.maxPendingBytesPerRoom, resources.maxPendingBytes),
  });
  const bufferBudget = new TransportBufferBudget({
    maxBytes: resources.maxBufferedBytesTotal,
    maxBytesPerRoom: Math.min(resources.maxBufferedBytesPerRoom, resources.maxBufferedBytesTotal),
    maxBytesPerTransport: Math.min(resources.maxBufferedBytes, resources.maxBufferedBytesTotal),
    maxPacketsPerTransport: resources.maxBufferedPackets,
  });
  const checkpoints = new CheckpointCoordinator({
    maxTasks: resources.maxPendingTasks,
    maxBytes: resources.maxPendingBytes,
    maxTasksPerOwner: resources.maxTasksPerConnection,
    maxLifecycleTasks: resources.maxConnections + resources.maxHttpSockets,
    budget: workBudget,
  });
  const sessions = new ServerSessionRegistry({
    maxSessions: resources.maxSessions,
    graceMs: resources.resumeGraceMs,
    persistentNames,
    onError,
    onRetire: async (session) => {
      try {
        await session.chain;
        const room = session.room ?? (await session.handle.ready);
        if (!closing || room.closed !== true) await room.disconnect(session.connection);
      } catch (error) {
        // Shutdown also closes the entire room. Its reserved close can cancel the redundant
        // per-session disconnect RPC after it was sent; actual worker exit still owns room capacity.
        if (!closing || error?.code !== 'ROOM_CLOSED') throw error;
      } finally {
        session.handle.release();
      }
    },
  });
  const delivery = new BoundedDeliveryQueue({
    latency,
    maxTasks: resources.maxPendingTasks,
    maxBytes: resources.maxPendingBytes,
    budget: workBudget,
    onError,
  });
  const ingressBytes = builtInWorkers
    ? Math.min(resources.maxInboundBytes, workerOptions.maxRequestBytes)
    : resources.maxInboundBytes;
  const inboundEvents = new Set([
    'chooseProfession',
    ...(builtInWorkers ? [] : ['hostFloor']),
    'playerAction',
    'playerRespawn',
    'requestResync',
    'clientCapabilities',
    'login',
    'leaveSession',
  ]);
  let eventLoopPrevious = performance.eventLoopUtilization();
  let eventLoopSample = Object.freeze({ utilization: 0, activeMs: 0, idleMs: 0 });
  const releaseHandshake = (request) => {
    const cleanup = pendingHandshakes.get(request);
    if (!cleanup) return false;
    pendingHandshakes.delete(request);
    cleanup();
    return true;
  };
  const stats = () =>
    Object.freeze({
      engine: roomFactory ? 'custom' : engine,
      connections: owners.size,
      transportConnections: io.engine.clientsCount,
      pendingHandshakes: pendingHandshakes.size,
      handshakeFailures: {
        total: handshakeFailures.total,
        counts: { ...handshakeFailures.counts },
        last: handshakeFailures.last ? { ...handshakeFailures.last } : null,
      },
      sessions: sessions.stats(),
      httpSockets: httpSockets.size,
      rooms: registry?.stats() ?? null,
      customMaps: [...customMapRooms]
        .filter(([, summary]) => summary !== null)
        .map(([namespace, summary]) => ({ namespace, ...summary })),
      delivery: delivery.stats(),
      pendingWork: workBudget.stats(),
      transportBuffers: bufferBudget.stats(),
      workerCapacity:
        workerCapacity === null
          ? null
          : Object.freeze({
              ...workerCapacity.stats(),
              profile: capacityProfile,
              startup: workerStartups.stats(),
            }),
      runtime: Object.freeze({
        rssBytes: process.memoryUsage.rss(),
        uptimeSeconds: process.uptime(),
        eventLoop: eventLoopSample,
      }),
      ingress: Object.freeze({ maxPacketBytes: ingressBytes }),
      checkpoint: Object.freeze({
        enabled: checkpointStore !== null,
        ...checkpoints.stats(),
        lastCheckpointId,
      }),
      closing,
    });
  const http = createServer({ maxHeaderSize: 8192 }, (request, response) => {
    if (request.url === '/health') {
      response.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      });
      response.end(JSON.stringify(stats()));
    } else {
      response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Chinese Dungeon authoritative game server\n');
    }
  });
  http.requestTimeout = 10000;
  http.headersTimeout = 10000;
  http.maxHeadersCount = 64;
  http.on('connection', (socket) => {
    if (closing || httpSockets.size >= resources.maxHttpSockets) return socket.destroy();
    httpSockets.add(socket);
    socket.once('close', () => httpSockets.delete(socket));
  });
  const io = new Server(http, {
    cors: { origin: true },
    transports: ['polling', 'websocket'],
    allowRequest: (request, next) => {
      if (maintenance) return next('SERVER_SWITCHING_SAVE', false);
      if (!isAllowedClientOrigin(request.headers.origin, request.headers.host))
        return next('ORIGIN_REFUSED', false);
      // Namespace-free sessions also consume capacity; generateId yields before registration.
      if (
        closing ||
        starting ||
        stopRequested ||
        checkpoints.active ||
        request.aborted ||
        request.socket?.destroyed ||
        io.engine.clientsCount + pendingHandshakes.size >= resources.maxConnections
      )
        return next(checkpoints.active ? 'CHECKPOINT_BUSY' : 'CONNECTION_LIMIT', false);
      const lifetime = request.res ?? request.socket;
      const cancel = () => releaseHandshake(request);
      pendingHandshakes.set(request, () => {
        request.off('aborted', cancel);
        lifetime?.off('close', cancel);
      });
      request.once('aborted', cancel);
      lifetime?.once('close', cancel);
      next(null, true);
    },
    maxHttpBufferSize: ingressBytes,
    // Browser stalls/background scheduling need headroom; a missed beat must not cause
    // a rapid disconnect/full-snapshot/reconnect cycle. Real absence still expires per peer.
    pingInterval: pingIntervalMs,
    pingTimeout: pingTimeoutMs,
    cleanupEmptyChildNamespaces: true,
    perMessageDeflate: false,
    httpCompression: false,
  });
  // Namespace/client records may disappear before a graceful native transport close.
  // Keep this server's transports until their own close, not just Engine.IO's logical close.
  const trackEngineTransport = (transport) => {
    if (transport?.name === 'polling') {
      if (transport.readyState === 'closed' || pollingTransports.has(transport)) return;
      pollingTransports.add(transport);
      transport.once('close', () => pollingTransports.delete(transport));
      return;
    }
    const websocket = transport?.name === 'websocket' ? transport.socket : null;
    if (!websocket || websocket.readyState === websocket.CLOSED || transportWebSockets.has(websocket)) return;
    transportWebSockets.add(websocket);
    websocket.once('close', () => transportWebSockets.delete(websocket));
  };
  io.engine.on('connection_error', ({ req, code, context }) => {
    releaseHandshake(req);
    // Record fixed reason codes only: raw URLs, headers, cookies and transport errors may contain secrets.
    const refusalReasons = ['SERVER_SWITCHING_SAVE', 'CHECKPOINT_BUSY', 'CONNECTION_LIMIT', 'ORIGIN_REFUSED'];
    const protocolReasons = [
      'UNKNOWN_TRANSPORT',
      'UNKNOWN_SID',
      'BAD_HANDSHAKE_METHOD',
      'BAD_REQUEST',
      'FORBIDDEN',
      'UNSUPPORTED_PROTOCOL_VERSION',
    ];
    const reason = refusalReasons.includes(context?.message)
      ? context.message
      : (Number.isInteger(code) && protocolReasons[code]) || 'UNKNOWN_HANDSHAKE_ERROR';
    handshakeFailures.total = Math.min(Number.MAX_SAFE_INTEGER, handshakeFailures.total + 1);
    handshakeFailures.counts[reason] = Math.min(
      Number.MAX_SAFE_INTEGER,
      (handshakeFailures.counts[reason] ?? 0) + 1,
    );
    handshakeFailures.last = { reason, at: new Date().toISOString() };
    const now = performance.now();
    if (now - lastHandshakeLogAt >= 10000) {
      lastHandshakeLogAt = now;
      reportSafely(log, `握手失败：${reason}（累计 ${handshakeFailures.total} 次，详细计数见 /health）`);
    }
  });
  io.engine.on('connection', (socket) => {
    trackEngineTransport(socket.transport);
    socket.on('upgrading', trackEngineTransport);
    socket.on('upgrade', trackEngineTransport);
    socket.once('close', () => {
      socket.off('upgrading', trackEngineTransport);
      socket.off('upgrade', trackEngineTransport);
    });
    const reserved = releaseHandshake(socket.request);
    // An aborted or shutdown handshake must not adopt a late transport.
    if (!reserved || closing || io.engine.clientsCount > resources.maxConnections) {
      socket.close(true);
      return;
    }
    // Include namespace-free Socket.IO rejects and Engine.IO controls before a game owner exists.
    transportBuffers.set(
      socket,
      trackTransportBuffer(socket, bufferBudget, onError, {
        readScope: (packet) => {
          const namespace = socketIoPacketNamespace(packet);
          return namespace === null
            ? '@protocol'
            : (namespaceWorkScopes.get(namespace) ?? namespace + '\0pending');
        },
        onRefuse: () => {
          for (const owner of [...owners.values()])
            if ((owner.socket.conn ?? owner.socket.client?.conn) === socket) drop(owner, 'BACKPRESSURE');
          socket.close(true);
        },
      }),
    );
  });

  const current = (owner) =>
    !closing &&
    owner.active &&
    !owner.transportGone &&
    owners.get(owner.socket.id) === owner &&
    owner.session?.owner === owner &&
    owner.session.phase === 'attached' &&
    registry.current(owner.namespace, owner.handle?.generation);
  const sendSessionRefusal = (owner, code) => {
    if (
      owner.sessionErrorSent ||
      owner.transportGone ||
      owner.socket.connected === false ||
      owners.get(owner.socket.id) !== owner
    )
      return;
    const data = readSessionError({ protocol: 2, code, connectionId: owner.socket.id });
    if (!data) return;
    const conn = owner.socket.conn ?? owner.socket.client?.conn;
    const buffer = conn && transportBuffers.get(conn);
    const scope = owner.resourceScope ?? owner.namespace + '\0pending';
    // Reserve room for this single small refusal AND the following namespace disconnect,
    // including in-flight packets. packetCreate still charges their actual encoded bytes.
    const bytes =
      Buffer.byteLength(JSON.stringify(['sessionError', data])) + Buffer.byteLength(owner.namespace) * 2 + 96;
    if (
      !buffer ||
      conn.readyState !== 'open' ||
      buffer.packets > resources.maxBufferedPackets - 2 ||
      (conn.writeBuffer?.length ?? 0) > resources.maxBufferedPackets - 2 ||
      !bufferBudget.canCharge(buffer, scope, bytes)
    )
      return;
    owner.sessionErrorSent = true;
    try {
      // Ordinary delivery is cancelled by drop(). Encode this fixed control packet now;
      // Socket.IO's graceful disconnect drains it before closing polling/WebSocket.
      owner.socket.emit('sessionError', data);
    } catch (error) {
      onError(error);
    }
  };
  const drop = (owner, code = 'DISCONNECTED') => {
    if (!owner.active) return;
    owner.professionRequest?.finish(null);
    sendSessionRefusal(owner, code);
    if (checkpoints.active && !closing) {
      owner.transportGone = true;
      if (owner.standaloneBuffer && owner.buffer) bufferBudget.close(owner.buffer);
      if (owner.dropQueued) {
        if (code !== 'DISCONNECTED') owner.dropCode = code;
        return;
      }
      owner.dropQueued = true;
      owner.dropCode = code;
      delivery.cancel(owner);
      // Pause IPC output immediately; native/session retirement is held until the joint commit.
      if (owner.session?.room && typeof owner.session.room.suspend === 'function') {
        try {
          Promise.resolve(owner.session.room.suspend(owner.session.connection)).catch(onError);
        } catch (error) {
          onError(error);
        }
      }
      if (
        !checkpoints.defer(
          owner,
          () => {
            owner.dropQueued = false;
            drop(owner, owner.dropCode);
          },
          { lifecycle: true },
        )
      )
        throw refuse('CHECKPOINT_LIFECYCLE_LIMIT');
      try {
        owner.socket.disconnect(true);
      } catch (error) {
        onError(error);
      }
      return;
    }
    owner.active = false;
    if (owner.standaloneBuffer && owner.buffer) bufferBudget.close(owner.buffer);
    if (owners.get(owner.socket.id) === owner) owners.delete(owner.socket.id);
    delivery.cancel(owner);
    const handle = owner.handle;
    const session = owner.session;
    if (session) {
      const retain = session.resumable && !closing && (persistentNames || code === 'DISCONNECTED');
      if (retain) {
        try {
          Promise.resolve(session.room.suspend(session.connection)).then(
            (paused) => {
              if (paused === false) void sessions.retire(session, 'SESSION_GONE');
            },
            (error) => {
              onError(error);
              void sessions.retire(session, 'SUSPEND_FAILED');
            },
          );
        } catch (error) {
          onError(error);
          void sessions.retire(session, 'SUSPEND_FAILED');
        }
      }
      sessions.detach(session, owner, { retain, code });
    } else {
      owner.chain
        .then(async () => {
          if (!handle) return;
          try {
            await (await handle.ready).disconnect(owner.socket.id);
          } finally {
            handle.release();
          }
        })
        .catch(onError);
    }
    try {
      const transport = owner.socket.conn ?? owner.socket.client?.conn;
      if (closing && code === 'SERVER_CLOSED' && typeof transport?.close === 'function') {
        // A normal shutdown is a transport outage, not a namespace kick. Keep the
        // client's reconnect/ticket path; explicit leaves and refusals stay final.
        transport.close(true);
      } else owner.socket.disconnect(true);
    } catch (error) {
      onError(error);
    }
    reportSafely(
      log,
      owner.namespace +
        ': connection closed (' +
        code +
        ')' +
        (code === 'DISCONNECTED' && owner.disconnectReason ? ' [' + owner.disconnectReason + ']' : ''),
    );
  };
  const emit = (owner, event, data) => {
    if (owner?.active && owner.socket.connected === false) drop(owner);
    if (!current(owner)) return false;
    if (typeof event !== 'string' || event.length > 64) return false;
    let packet;
    try {
      packet = freezePacket(data, { maxBytes: resources.maxInboundBytes });
    } catch (error) {
      onError(error);
      drop(owner, 'OUTBOUND_LIMIT');
      return false;
    }
    const bytes =
      packet.bytes + Buffer.byteLength(JSON.stringify(event)) + Buffer.byteLength(owner.namespace) + 32;
    const conn = owner.socket.conn ?? owner.socket.client?.conn;
    if (
      delivery.ownerCount(owner) + checkpoints.ownerCount(owner) >= resources.maxTasksPerConnection ||
      !bufferBudget.canCharge(owner.buffer, owner.resourceScope, bytes) ||
      (conn?.writeBuffer?.length ?? 0) >= resources.maxBufferedPackets
    ) {
      drop(owner, 'BACKPRESSURE');
      return false;
    }
    const accepted = delivery.schedule(
      owner,
      () => {
        if (!current(owner) || owner.socket.connected === false) return;
        if (
          (conn?.writeBuffer?.length ?? 0) >= resources.maxBufferedPackets ||
          !bufferBudget.canCharge(owner.buffer, owner.resourceScope, bytes)
        )
          return drop(owner, 'BACKPRESSURE');
        try {
          // The Engine.IO packetCreate hook charges once after encoding, including control frames.
          if (owner.standaloneBuffer) bufferBudget.charge(owner.buffer, owner.resourceScope, bytes);
          owner.socket.emit(event, packet.data);
        } catch (error) {
          onError(error);
          drop(owner, 'TRANSPORT_ERROR');
        }
      },
      { bytes },
    );
    if (!accepted) drop(owner, 'DELIVERY_LIMIT');
    return accepted;
  };
  registry = new ServerRoomRegistry({
    roomFactory:
      trustedNativeRoomFactory ??
      roomFactory ??
      (engine === 'native'
        ? (context) =>
            workerStartups.run(() => createNativeWorkerRoom(context, workerOptions), {
              isCurrent: () => registry.current(context.name, context.generation),
            })
        : (context) =>
            new GameRoom({
              send: context.send,
              seed: context.seed,
              maxLog,
              limits: roomLimits,
              onError,
            })),
    validateRoom:
      trustedNativeRoomFactory === null
        ? undefined
        : async (room, context) => {
            // Keep the default parent process light: only the explicitly selected local
            // composition loads native types here. Normal production rooms stay in Workers.
            const { isTrustedNativeRuntimeRoom } = await import('./native-runtime.mjs');
            if (
              !isTrustedNativeRuntimeRoom(room, nativeWorkerNativeOptions(nativeOptions), {
                seed: context.seed,
                gameSetup: context.gameSetup,
                limits: roomLimits,
              })
            )
              throw refuse('INVALID_TRUSTED_NATIVE_ROOM');
            return true;
          },
    createContext: (name, generation, gameSetup) => {
      const restored = recoveryEntries.get(name);
      recoveryEntries.delete(name); // Only this fresh generation may adopt the committed world.
      const customMapSource = customMapSources.get(name);
      customMapSources.delete(name);
      if (customMapRooms.has(name) && !restored && !customMapSource) throw refuse('CUSTOM_MAP_ROOM_CLOSED');
      return {
        seed: customMapSource ? null : (seed ?? gameSetup?.seed ?? null),
        // Committed rooms already carry their own configuration inside the checkpoint.
        gameSetup: restored || customMapSource ? null : gameSetup,
        ...(customMapSource ? { customMapSource } : {}),
        ...(restored ?? {}),
        limits: Object.freeze({ ...roomLimits }),
        ...(trustedNativeRoomFactory === null
          ? {}
          : { nativeOptions: Object.freeze(nativeWorkerNativeOptions(nativeOptions)) }),
        serverLimits: Object.freeze({ ...resources }),
        onError,
        send: (connection, event, data) => {
          const owner = sessions.route(connection);
          return owner &&
            owner.namespace === name &&
            owner.handle?.generation === generation &&
            registry.current(name, generation)
            ? emit(owner, event, data)
            : false;
        },
      };
    },
    onRetire: (name, generation, code) => {
      if (namespaceWorkScopes.get(name) === name + '\0' + generation) namespaceWorkScopes.delete(name);
      for (const owner of [...owners.values()])
        if (owner.namespace === name && owner.handle?.generation === generation) drop(owner, code);
      sessions.retireRoom(name, generation, code);
    },
    reserveWorker:
      workerCapacity === null
        ? null
        : () => {
            const lease = workerCapacity.reserve();
            if (!lease) throw refuse('WORKER_CAPACITY_LIMIT');
            return lease;
          },
    maxRooms: resources.maxRooms,
    maxConnectionsPerRoom: resources.maxConnectionsPerRoom,
    idleRoomMs: resources.idleRoomMs,
    closeTimeoutMs: resources.closeTimeoutMs,
    onError,
  });
  const enqueue = (owner, run, bytes = 0) => {
    // A saved hold can outlive its transport. Skipping obsolete input must not turn a resumable
    // DISCONNECTED departure into an INGRESS_LIMIT retirement when the checkpoint releases it.
    if (!current(owner)) return;
    if (delivery.ownerCount(owner) + checkpoints.ownerCount(owner) >= resources.maxTasksPerConnection)
      return drop(owner, 'INGRESS_LIMIT');
    if (checkpoints.active) {
      if (!checkpoints.defer(owner, () => enqueue(owner, run, bytes), { bytes }))
        return drop(owner, 'INGRESS_LIMIT');
      return;
    }
    const accepted = delivery.schedule(
      owner,
      () => {
        owner.chain = owner.session.chain = owner.session.chain
          .then(() => current(owner) && run())
          .catch((error) => {
            onError(error);
            drop(owner, error?.code ?? 'ROOM_ERROR');
          });
        return owner.chain;
      },
      { bytes },
    );
    if (!accepted) drop(owner, 'DELIVERY_LIMIT');
  };
  const onConnection = (socket) => {
    if (maintenance) return socket.disconnect(true);
    if (checkpoints.active) {
      // A handshake admitted just before the freeze can finish late. Hold its birth and early input.
      const pending = { active: true, resourceScope: socket.nsp.name + '\0pending' };
      const cancel = () => {
        pending.active = false;
        checkpoints.cancel(pending);
      };
      const collect = (event, incoming) => {
        if (!inboundEvents.has(event)) return;
        try {
          const packet = freezePacket(incoming, { maxBytes: ingressBytes });
          if (
            !checkpoints.defer(pending, () => owners.get(socket.id)?.receive?.(event, packet.data), {
              bytes: packet.bytes,
            })
          )
            socket.disconnect(true);
        } catch {
          socket.disconnect(true);
        }
      };
      socket.once('disconnect', cancel);
      socket.onAny(collect);
      if (
        !checkpoints.defer(pending, () => {
          socket.offAny(collect);
          socket.off('disconnect', cancel);
          if (pending.active && socket.connected) onConnection(socket);
        })
      )
        socket.disconnect(true);
      return;
    }
    namespaceObjects.set(socket.nsp.name, socket.nsp);
    if (closing || owners.size >= resources.maxConnections) return socket.disconnect(true);
    if (owners.has(socket.id)) drop(owners.get(socket.id), 'REPLACED');
    const owner = {
      socket,
      namespace: socket.nsp.name,
      active: true,
      handle: null,
      session: null,
      resumed: false,
      chain: Promise.resolve(),
      buffer: null,
      tokens: resources.ingressBurst,
      at: performance.now(),
      transportGone: false,
      dropQueued: false,
      dropCode: null,
      receive: null,
      resourceScope: null,
      standaloneBuffer: false,
      admission: null,
      sessionErrorSent: false,
    };
    owners.set(socket.id, owner);
    // A new page can arrive while the former page's unfinished birth is still
    // being removed by its Worker. Keep this connection bounded and wait for the
    // actual name release; do not misreport an offline body as another online page.
    socket.on('disconnect', (reason) => {
      owner.disconnectReason = [
        'ping timeout',
        'transport close',
        'transport error',
        'client namespace disconnect',
        'server namespace disconnect',
      ].includes(reason)
        ? reason
        : 'transport closed';
      drop(owner);
    });
    const admit = () => {
      if (closing || !owner.active || owner.transportGone || socket.connected === false) return;
      if (checkpoints.active) {
        if (!checkpoints.defer(owner, admit, { lifecycle: true })) drop(owner, 'CHECKPOINT_LIFECYCLE_LIMIT');
        return;
      }
      try {
        const requested = socket.handshake.query?.name;
        if (persistentNames && (typeof requested !== 'string' || requested.length > 256))
          throw refuse('INVALID_PLAYER_NAME');
        const name = cleanPlayerName(requested),
          birthName = playerBirthName(name);
        if (persistentNames && !name) throw refuse('INVALID_PLAYER_NAME');
        const knownName =
          persistentNames &&
          (sessions.hasName(name, owner.namespace) || sessions.hasName(birthName, owner.namespace));
        if (customMapRooms.has(owner.namespace) && !registry.has(owner.namespace))
          throw refuse('CUSTOM_MAP_ROOM_CLOSED');
        const auth = (owner.admission = readGameServerAuth(socket.handshake.auth, {
          seed: engine === 'native' && !customMapRooms.has(owner.namespace) ? seed : null,
          resuming: knownName,
        }));
        if (requireProfessionSelection && auth.professionSelection !== PROFESSION_SELECTION_CAPABILITY)
          throw refuse('CAPABILITY_REQUIRED');
        if (persistentNames) {
          if (auth.sessionResume !== SESSION_RESUME_MARKER || auth.nameResume !== NAME_RESUME_CAPABILITY)
            throw refuse('CAPABILITY_REQUIRED');
          const retirements = [
            sessions.pendingNameRetirement(name, owner.namespace),
            ...(name === birthName ? [] : [sessions.pendingNameRetirement(birthName, owner.namespace)]),
          ].filter(Boolean);
          if (retirements.length) {
            owner.chain = Promise.all(retirements);
            owner.chain.then(admit, (error) => {
              onError(error);
              drop(owner, error?.code ?? 'SESSION_GONE');
            });
            return;
          }
          owner.session =
            sessions.claimName(name, owner.namespace, owner) ??
            (name === birthName ? null : sessions.claimName(birthName, owner.namespace, owner));
          if (owner.session) {
            owner.handle = owner.session.handle;
            owner.chain = owner.session.chain;
            owner.resumed = true;
            if (!registry.current(owner.namespace, owner.handle.generation)) throw refuse('SESSION_GONE');
          } else {
            // An obsolete credential must not silently create a default character
            // after an unfinished birth or an unsaved server restart. The client
            // may retry only a genuinely unconfirmed birth with its original draft.
            if (Object.hasOwn(auth, 'resumeToken') && !(managedWorldId && auth.worldId !== managedWorldId))
              throw refuse('INVALID_SESSION');
            owner.handle = registry.acquire(owner.namespace, managedGameSetup ?? auth.gameSetup);
            owner.session = sessions.reserve(socket.id, owner.namespace, owner, owner.handle, birthName);
          }
        } else if (Object.hasOwn(auth, 'resumeToken')) {
          if (auth.sessionResume !== SESSION_RESUME_MARKER) throw refuse('INVALID_SESSION');
          owner.session = sessions.claim(auth.resumeToken, owner.namespace, owner);
          owner.handle = owner.session.handle;
          owner.chain = owner.session.chain;
          owner.resumed = true;
          if (!registry.current(owner.namespace, owner.handle.generation)) throw refuse('SESSION_GONE');
        } else {
          owner.handle = registry.acquire(owner.namespace, managedGameSetup ?? auth.gameSetup);
          owner.session = sessions.reserve(socket.id, owner.namespace, owner, owner.handle);
        }
        owner.resourceScope = owner.namespace + '\0' + owner.handle.generation;
        namespaceWorkScopes.set(owner.namespace, owner.resourceScope);
      } catch (error) {
        onError(error);
        drop(owner, error.code);
        return;
      }
      const conn = socket.conn ?? socket.client?.conn;
      if (conn && typeof conn === 'object') {
        let buffer = transportBuffers.get(conn);
        if (!buffer) {
          buffer = trackTransportBuffer(conn, bufferBudget, onError);
          transportBuffers.set(conn, buffer);
        }
        owner.buffer = buffer;
      } else {
        owner.buffer = bufferBudget.createBuffer();
        owner.standaloneBuffer = true;
      }
      owner.receive = (event, incoming) => {
        if (!current(owner)) return;
        if (maintenance && event !== 'leaveSession') return;
        const now = performance.now();
        owner.tokens = Math.min(
          resources.ingressBurst,
          owner.tokens + (Math.max(0, now - owner.at) * resources.ingressPerSecond) / 1000,
        );
        owner.at = now;
        if (owner.tokens < 1) return drop(owner, 'RATE_LIMITED');
        owner.tokens--;
        if (typeof event !== 'string' || event.length > 64) return drop(owner, 'INVALID_EVENT');
        if (!inboundEvents.has(event)) return;
        let packet;
        try {
          packet = freezePacket(incoming, { maxBytes: ingressBytes });
        } catch (error) {
          onError(error);
          drop(owner, 'INVALID_PAYLOAD');
          return;
        }
        if (event === 'leaveSession') {
          if (packet.data?.protocol !== 2 || Object.keys(packet.data).length !== 1)
            return drop(owner, 'INVALID_PAYLOAD');
          return drop(owner, 'LEFT');
        }
        if (event === 'chooseProfession') {
          const choice = packet.data,
            pending = owner.professionRequest;
          if (
            pending &&
            choice?.protocol === 2 &&
            choice.requestId === pending.id &&
            Object.keys(choice).length === 3 &&
            PROFESSIONS.includes(choice.profession)
          )
            pending.finish({ profession: choice.profession });
          return;
        }
        enqueue(
          owner,
          async () => {
            const room = await registry.activeRoom(owner.namespace, owner.handle.generation);
            if (current(owner)) return room.message(owner.session.connection, event, packet.data);
          },
          packet.bytes,
        );
      };
      socket.onAny(owner.receive);
      if (
        !emit(owner, 'sessionProgress', {
          protocol: 2,
          connectionId: socket.id,
          phase: 'preparing-room',
        })
      )
        return;
      const name = socket.handshake.query?.name;
      enqueue(owner, async () => {
        const room = await registry.activeRoom(owner.namespace, owner.handle.generation);
        if (!current(owner)) return;
        if (
          !emit(owner, 'sessionProgress', {
            protocol: 2,
            connectionId: socket.id,
            phase: owner.resumed ? 'restoring' : 'joining',
          })
        )
          return;
        const session = owner.session;
        session.room = room;
        if (owner.resumed) {
          const state = await room.sessionState(session.connection);
          if (!current(owner)) return;
          if (
            !state ||
            state.playerId !== session.playerId ||
            !Number.isSafeInteger(state.lastSeq) ||
            state.lastSeq < 0
          )
            throw refuse('SESSION_GONE');
          if (
            !emit(owner, 'sessionWelcome', {
              protocol: 2,
              resumeToken: session.token,
              playerId: state.playerId,
              lastSeq: state.lastSeq,
              resumed: true,
              graceMs: sessions.graceMs,
              ...(persistentNames ? { identityMode: 'name' } : {}),
              ...(managedWorldId ? { worldId: managedWorldId } : {}),
            })
          )
            return;
          if (!current(owner)) return;
          const result = await room.resume(session.connection);
          if (result?.ok !== true) throw refuse(result?.code ?? 'SESSION_GONE');
          if (current(owner)) reportSafely(log, owner.namespace + ': ' + session.playerId + ' resumed');
          return;
        }
        const resumeSupported =
          owner.admission.sessionResume === SESSION_RESUME_MARKER &&
          ['sessionState', 'suspend', 'resume'].every((method) => typeof room[method] === 'function');
        let creation = owner.admission.creation;
        if (
          engine === 'native' &&
          (requireProfessionSelection ||
            owner.admission.professionSelection === PROFESSION_SELECTION_CAPABILITY)
        ) {
          creation = await new Promise((resolveChoice) => {
            const id = randomUUID();
            const timer = setTimeout(() => drop(owner, 'DISCONNECTED'), 5 * 60_000);
            timer.unref?.();
            const pending = {
              id,
              finish(value) {
                if (owner.professionRequest !== pending) return;
                clearTimeout(timer);
                owner.professionRequest = null;
                resolveChoice(value);
              },
            };
            owner.professionRequest = pending;
            emit(owner, 'sessionProgress', {
              protocol: 2,
              connectionId: socket.id,
              phase: 'choosing-profession',
            });
            if (
              !emit(owner, 'characterCreation', {
                protocol: 2,
                connectionId: socket.id,
                requestId: id,
                professions: PROFESSIONS,
              })
            )
              pending.finish(null);
          });
          if (!creation || !current(owner)) return;
          emit(owner, 'sessionProgress', { protocol: 2, connectionId: socket.id, phase: 'joining' });
        }
        if (
          resumeSupported &&
          !emit(owner, 'sessionWelcome', {
            protocol: 2,
            resumeToken: session.token,
            playerId: null,
            lastSeq: 0,
            resumed: false,
            graceMs: sessions.graceMs,
            ...(persistentNames ? { identityMode: 'name' } : {}),
            ...(managedWorldId ? { worldId: managedWorldId } : {}),
          })
        )
          return;
        const id = await room.connect(
          session.connection,
          persistentNames ? session.name : typeof name === 'string' ? name : '',
          creation,
        );
        if (typeof id !== 'string' || !id.trim()) throw refuse('ROOM_JOIN_REJECTED');
        session.playerId = id;
        await registry.activeRoom(owner.namespace, owner.handle.generation);
        if (resumeSupported && current(owner)) sessions.enable(session);
        if (current(owner)) reportSafely(log, owner.namespace + ': ' + String(id) + ' joined');
      });
    };
    admit();
  };
  namespaceObjects.set('/', io.of('/'));
  io.of('/').on('connection', onConnection);
  io.of((name, _auth, next) => {
    if (
      closing ||
      !ROOM_NAME.test(name) ||
      (!namespaceReservations.has(name) && namespaceReservations.size >= resources.maxRooms)
    )
      return next(null, false);
    namespaceReservations.add(name);
    next(null, true);
  }).on('connection', onConnection);
  const ticker = setInterval(() => {
    const currentLoop = performance.eventLoopUtilization();
    const interval = performance.eventLoopUtilization(currentLoop, eventLoopPrevious);
    eventLoopPrevious = currentLoop;
    eventLoopSample = Object.freeze({
      utilization: interval.utilization,
      activeMs: interval.active,
      idleMs: interval.idle,
    });
    if (starting || checkpoints.active) return;
    sessions.sweep();
    registry.tick();
    for (const name of [...namespaceReservations]) {
      if (
        name !== '/' &&
        !customMapRooms.has(name) &&
        !registry.has(name) &&
        !namespaceObjects.get(name)?.sockets?.size
      ) {
        namespaceReservations.delete(name);
        namespaceObjects.delete(name);
      }
    }
  }, 1000);
  ticker.unref();

  const captureCheckpoint = (nextDirectory = null, detached = false) => {
    if (closing || (stopRequested && !checkpointOnExit)) return Promise.reject(refuse('SERVER_CLOSED'));
    // Include room preparation: its queued join may not have published the choice yet.
    // Waiting for that join while checkpoint admission is frozen would wait on user input.
    if (
      [...owners.values()].some(
        (owner) =>
          owner.active &&
          !owner.resumed &&
          owner.session?.resumable !== true &&
          engine === 'native' &&
          (requireProfessionSelection ||
            owner.admission?.professionSelection === PROFESSION_SELECTION_CAPABILITY),
      )
    )
      return Promise.reject(refuse('CHARACTER_CREATION_PENDING'));
    if (!checkpointStore) return Promise.reject(refuse('CHECKPOINT_DIRECTORY_REQUIRED'));
    if (saving || checkpoints.active || importingMap) return Promise.reject(refuse('CHECKPOINT_BUSY'));
    checkpoints.begin();
    registry.pause(true);
    const checkpointId = randomUUID();
    const heldRooms = [];
    saving = (async () => {
      let freshStore = null;
      try {
        // A delayed delivery has not yet assigned session.chain. Drain transport admission first,
        // including attached/detached session jobs, then take native FIFO capture-hold leases.
        await delivery.idle();
        await sessions.drainSessions();
        await delivery.idle();
        const rooms = [...(await registry.checkpointRooms())].sort((a, b) =>
          a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
        );
        const capturedAt = Date.now();
        const initialSessions = sessions.exportSessions({ capturedAt });
        // A cancelled character selection may leave a warm but empty room.
        // The save manager never publishes these saves, so skip them before
        // spending quota on an unreachable room blob and manifest.
        if (managedWorldId && !initialSessions.length && !customMapRooms.size)
          return Object.freeze({ skipped: true, reason: 'NO_SERVER_SESSION' });
        // Select a common destination under the capture barrier. An automatic
        // point never becomes the manual writer or changes its published ID.
        if (nextDirectory !== null) freshStore = await createRecoveryStore({ directory: nextDirectory });
        const references = [];
        for (const { name, generation, room } of rooms) {
          if (
            !registry.current(name, generation) ||
            !['prepareCheckpoint', 'releaseCheckpoint'].every((method) => typeof room[method] === 'function')
          )
            throw refuse('CHECKPOINT_UNSUPPORTED_ROOM');
          const receipt = await room.prepareCheckpoint({
            directory: nextDirectory ?? checkpointDirectory,
            roomKey: name,
            checkpointId,
            capturedAt,
          });
          heldRooms.push(room);
          if (
            receipt?.checkpointId !== checkpointId ||
            receipt.roomKey !== name ||
            !registry.current(name, generation)
          )
            throw refuse('CHECKPOINT_ROOM_MISMATCH');
          references.push({
            namespace: name,
            id: receipt.id,
            bindingDigest: receipt.bindingDigest,
            count: receipt.count,
            revision: receipt.revision,
          });
        }
        await delivery.idle();
        // No ordinary RPC can be awaited here: every room is holding its FIFO after its receipt.
        const exported = sessions.exportSessions({ capturedAt });
        const serialized = serializeRecoveryManifest({
          checkpointId,
          capturedAt,
          seed,
          nativeOptions: nativeWorkerNativeOptions(nativeOptions),
          roomLimits,
          rooms: references,
          sessions: exported,
          persistentNames,
        });
        const committed = await (freshStore ?? checkpointStore).write({ roomKey: RECOVERY_MANIFEST_KEY, serialized });
        if (freshStore && !detached) {
          const previous = checkpointStore;
          checkpointDirectory = nextDirectory;
          checkpointStore = freshStore;
          freshStore = null;
          await previous.close();
        }
        if (!detached) lastCheckpointId = committed.id;
        return Object.freeze({
          id: committed.id,
          checkpointId,
          capturedAt,
          rooms: references.length,
          sessions: exported.length,
          customMaps: customMapRooms.size,
          bytes: committed.bytes,
        });
      } finally {
        if (freshStore) await freshStore.close().catch(onError);
        for (const room of heldRooms.reverse()) {
          try {
            const released = await room.releaseCheckpoint(checkpointId);
            if (released !== true && released?.released !== true) throw refuse('CHECKPOINT_RELEASE_FAILED');
          } catch (error) {
            onError(error);
            void room.close().catch(onError);
          }
        }
        registry.pause(false);
        checkpoints.release(onError);
        saving = null;
      }
    })();
    return saving;
  };

  const saveCheckpoint = () => captureCheckpoint();

  const restoreCommitted = async () => {
    if (!recovered) return;
    const bootstrapHandles = [];
    try {
      for (const entry of recovered.rooms) {
        namespaceReservations.add(entry.namespace);
        bootstrapHandles.push(registry.acquire(entry.namespace));
      }
      await Promise.all(bootstrapHandles.map((handle) => handle.ready));
      // Birth reservations are not extra player slots. Starting holds idle retirement, so release
      // them before reacquiring the real per-session handles (including a full restored room).
      for (const handle of bootstrapHandles) handle.release();
      const bindings = new Map();
      for (const entry of recovered.sessions) {
        const room = registry.room(entry.namespace),
          state = await room.sessionState(entry.connection);
        if (!state || state.playerId !== entry.playerId) throw refuse('RECOVERY_SESSION_MISMATCH');
        bindings.set(entry.connection, {
          room,
          playerId: state.playerId,
          lastSeq: state.lastSeq,
          ackSeq: state.ackSeq,
        });
      }
      const records = await sessions.importSessions(recovered.sessions, {
        bindings,
        acquire: (namespace) => registry.acquire(namespace),
      });
      // Expired tickets are not filtered away: retire the associated body, Host result ledger,
      // worker peer and newly acquired reservation before opening any listener/claim path.
      const retireExpired = async (namespace = null) => {
        const now = Date.now();
        const expired = records.filter(
          (record) =>
            record.phase === 'detached' &&
            (namespace === null || record.namespace === namespace) &&
            now >= record.expiresAt,
        );
        for (const record of expired) {
          const room = record.room;
          await sessions.retire(record, 'SESSION_EXPIRED');
          if (await room.sessionState(record.connection)) throw refuse('RECOVERY_EXPIRY_CLEANUP_FAILED');
        }
        return expired.length > 0;
      };
      // Each successful pass removes at least one of this bounded set; no deadline is renewed.
      while (await retireExpired()) {
        /* A prior cleanup may itself have crossed another deadline. */
      }
      if (recoveryEntries.size) throw refuse('RECOVERY_ROOM_MISMATCH');
      for (const entry of recovered.rooms) {
        const room = registry.room(entry.namespace);
        while (await retireExpired(entry.namespace)) {
          /* Final per-room check before timer activation. */
        }
        const stats = typeof room.stats === 'function' ? await room.stats() : room.stats;
        if (stats?.customMap != null) {
          if (!isCustomMapSummary(stats.customMap)) throw refuse('CUSTOM_MAP_INVALID_SOURCE');
          customMapRooms.set(entry.namespace, freezePacket(stats.customMap).data);
          const handle = bootstrapHandles.find((candidate) => candidate.name === entry.namespace);
          if (!handle || !registry.retain(handle.name, handle.generation))
            throw refuse('RECOVERY_ROOM_MISMATCH');
        }
        const expected = records.filter(
          (record) => record.namespace === entry.namespace && record.phase === 'detached',
        ).length;
        if (stats?.pendingRemoval !== 0 || stats.nativeActors !== expected || stats.size !== expected)
          throw refuse('RECOVERY_EXPIRY_CLEANUP_FAILED');
        if (typeof room.activateRecovery !== 'function') throw refuse('RECOVERY_ACTIVATION_REQUIRED');
        await room.activateRecovery();
      }
    } finally {
      for (const handle of bootstrapHandles) handle.release();
    }
  };

  /** Local administrator API only. There is deliberately no Socket.IO map-upload or world-replace event. */
  const importCustomMap = (file, options = {}) => {
    if (closing || stopRequested || starting) return Promise.reject(refuse('SERVER_CLOSED'));
    if (!builtInWorkers) return Promise.reject(refuse('CUSTOM_MAP_REQUIRES_NATIVE_WORKERS'));
    if (importingMap || saving || checkpoints.active) return Promise.reject(refuse('CUSTOM_MAP_BUSY'));
    let namespace;
    try {
      ({ namespace = null } = readServerOptionRecord(options, ['namespace'], 'CUSTOM_MAP_INVALID_OPTIONS'));
      if (namespace !== null && (typeof namespace !== 'string' || !/^\/[\w-]{1,40}$/.test(namespace)))
        throw refuse('CUSTOM_MAP_INVALID_NAMESPACE');
    } catch (error) {
      return Promise.reject(error);
    }
    const task = (async () => {
      let handle = null,
        selected = null;
      try {
        const source = await inspectCustomMapFile(file);
        if (closing || stopRequested) throw refuse('SERVER_CLOSED');
        selected = namespace;
        if (selected === null) {
          const base = '/map-' + source.sha256.slice(0, 10);
          selected = base;
          for (let suffix = 2; namespaceReservations.has(selected) || registry.has(selected); suffix++)
            selected = base + '-' + suffix;
        }
        if (registry.has(selected) || namespaceReservations.has(selected))
          throw refuse('CUSTOM_MAP_ROOM_EXISTS');
        if (namespaceReservations.size >= resources.maxRooms) throw refuse('ROOM_LIMIT');
        namespaceReservations.add(selected);
        customMapSources.set(selected, source);
        customMapRooms.set(selected, null);
        handle = registry.acquire(selected);
        const room = await handle.ready;
        const state = typeof room.stats === 'function' ? await room.stats() : room.stats;
        if (!isCustomMapSummary(state?.customMap) || state.customMap.sha256 !== source.sha256)
          throw refuse('CUSTOM_MAP_NATIVE_MISMATCH');
        if (closing || stopRequested || !registry.retain(selected, handle.generation))
          throw refuse('SERVER_CLOSED');
        const summary = freezePacket(state.customMap).data;
        customMapRooms.set(selected, summary);
        const advertisedHost = ['0.0.0.0', '::'].includes(host) ? '127.0.0.1' : host;
        const url =
          'http://' +
          (advertisedHost.includes(':') ? '[' + advertisedHost + ']' : advertisedHost) +
          ':' +
          http.address().port +
          selected;
        const receipt = Object.freeze({ namespace: selected, url, ...summary });
        reportSafely(log, '自制地图已导入：' + summary.title + '；联机地址：' + url);
        return receipt;
      } catch (error) {
        // A duplicate/refused name belongs to someone else; never retire or remove its reservation.
        if (selected && customMapRooms.get(selected) === null) {
          if (handle) registry.retire(selected, handle.generation, 'CUSTOM_MAP_IMPORT_FAILED');
          customMapSources.delete(selected);
          customMapRooms.delete(selected);
          if (!namespaceObjects.get(selected)?.sockets?.size) namespaceReservations.delete(selected);
        }
        throw error;
      } finally {
        handle?.release();
      }
    })();
    importingMap = task.finally(() => {
      importingMap = null;
    });
    return importingMap;
  };

  const close = () => {
    if (closePromise) return closePromise;
    stopRequested = true;
    closePromise = (async () => {
      if (importingMap) await importingMap.catch(onError);
      if (saving) await saving.catch(onError);
      if (!starting && checkpointOnExit && checkpointStore) {
        try {
          const receipt = await saveCheckpoint();
          reportSafely(log, 'checkpoint committed: ' + receipt.id);
        } catch (error) {
          onError(error);
        }
      }
      closing = true;
      workerStartups?.close();
      clearInterval(ticker);
      for (const request of [...pendingHandshakes.keys()]) releaseHandshake(request);
      for (const owner of [...owners.values()]) drop(owner, 'SERVER_CLOSED');
      delivery.close();
      // close(true) cannot re-enter an already-closing Polling transport. Complete its
      // existing native callback, which clears its close timer and Engine.IO heartbeat.
      for (const transport of [...pollingTransports]) {
        const complete = transport.shouldClose;
        if (typeof complete !== 'function') continue;
        transport.shouldClose = null;
        try {
          complete();
        } catch (error) {
          onError(error);
        }
      }
      // Engine.IO's WS server disables clientTracking, and logical socket close can
      // precede the actual WS close handshake. Terminate only this server's own WSs.
      const webSocketsClosed = Promise.all(
        [...transportWebSockets].map(
          (websocket) =>
            new Promise((resolve) => {
              if (websocket.readyState === websocket.CLOSED) return resolve();
              websocket.once('close', resolve);
              try {
                websocket.terminate();
              } catch (error) {
                websocket.off('close', resolve);
                onError(error);
                resolve();
              }
            }),
        ),
      );
      for (const socket of [...httpSockets]) socket.destroy();
      const socketsClosed = new Promise((resolve) => {
        try {
          io.close(() => resolve());
        } catch (error) {
          onError(error);
          resolve();
        }
      });
      await deadline(
        Promise.allSettled([sessions.close(), registry.close(), socketsClosed, webSocketsClosed]),
        resources.closeTimeoutMs,
      );
      if (checkpointStore) await checkpointStore.close();
    })();
    return closePromise;
  };
  try {
    await restoreCommitted();
    if (managedGameSetup && recovered) {
      for (const entry of recovered.rooms) {
        const room = registry.room(entry.namespace);
        const stats = typeof room.stats === 'function' ? await room.stats() : room.stats;
        if (
          !stats?.customMap &&
          typeof room.configureGameSetup === 'function' &&
          (await room.configureGameSetup(managedGameSetup)) !== true
        )
          throw refuse('SAVE_CONFIGURATION_FAILED');
      }
    }
    starting = false;
    await new Promise((resolve, reject) => {
      const failed = (error) => reject(error);
      http.once('error', failed);
      http.listen({ port, host }, () => {
        http.removeListener('error', failed);
        resolve();
      });
    });
    if (customMapFile !== null) await importCustomMap(customMapFile, { namespace: customMapRoom });
  } catch (error) {
    await close();
    throw error;
  }
  http.on('error', onError);
  return Object.freeze({
    port: http.address().port,
    host,
    room: (name = '/') => registry.room(name),
    stats,
    saveCheckpoint,
    ...(managedWorldId ? {
      saveInFreshBatch: (directory) => captureCheckpoint(directory),
      saveRecoveryPoint: (directory) => captureCheckpoint(directory, true),
    } : {}),
    pauseAdmission(paused) {
      maintenance = paused === true;
      if (maintenance)
        for (const owner of owners.values())
          if (owner.session?.resumable !== true) drop(owner, 'DISCONNECTED');
    },
    importCustomMap,
    close,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cliOptions = readServerArguments(process.argv.slice(2));
  const server = await startGameServer({
    persistentNames: (cliOptions.engine ?? 'native') === 'native',
    ...cliOptions,
    log: (line) => console.log('[server] ' + line),
  });
  const state = server.stats();
  console.log(state.engine + ' game server listening on ' + server.host + ':' + server.port);
  if (server.host === '0.0.0.0') {
    console.log('[server] 本机联机地址：http://127.0.0.1:' + server.port);
    console.log('[server] 局域网玩家使用本机实际局域网IP替换上述地址中的127.0.0.1。');
  }
  if (state.sessions.identityMode === 'name')
    console.log(
      '[server] 同名续玩已启用；离线角色不会超时删除。' +
        (state.checkpoint.enabled ? '重启前请成功保存存档。' : '未配置存档目录，当前仅在内存中保留角色。'),
    );
  if (state.workerCapacity !== null) {
    const profile = state.workerCapacity.profile;
    console.log(
      '[server] worker slots=' +
        profile.effectiveWorkers +
        ', parallel startups=' +
        profile.maxStartingWorkers +
        ', reserved per room=' +
        profile.perWorkerReservationMb +
        ' MiB, pool budget=' +
        profile.memoryBudgetMb +
        ' MiB (configuration budget, not RSS)',
    );
  }
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    await server.close();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
