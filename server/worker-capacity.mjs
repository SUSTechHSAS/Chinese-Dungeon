import { availableParallelism, totalmem } from 'node:os';

const MIB = 1024 * 1024;
const MAX_WORKERS = 4096;
const PHASES = Object.freeze(['queued', 'starting', 'running', 'closing']);
const RESOURCE_KEYS = Object.freeze(['maxOldGenerationSizeMb', 'maxYoungGenerationSizeMb', 'stackSizeMb']);
const MACHINE_KEYS = Object.freeze([
  'maxWorkers',
  'maxStartingWorkers',
  'memoryBudgetMb',
  'workerOverheadMb',
  'parentReserveMb',
]);
const ENVIRONMENT_KEYS = Object.freeze(['cpuCount', 'totalMemoryMb', 'constrainedMemoryMb']);
const PROFILE_KEYS = Object.freeze([
  'configuredRooms',
  'configuredMaxWorkers',
  'configuredMaxStartingWorkers',
  'configuredMemoryBudgetMb',
  'effectiveWorkers',
  'maxStartingWorkers',
  'perWorkerReservationMb',
  'memoryBudgetMb',
  'resourceLimits',
  'cpuCount',
  'cpuWorkerLimit',
  'memoryWorkerLimit',
  'totalMemoryMb',
  'constrainedMemoryMb',
  'availableMemoryMb',
  'parentReserveMb',
  'workerOverheadMb',
  'automaticMemoryBudget',
]);
const failure = (code, detail = code) => Object.assign(new RangeError(detail), { code });
const positiveInteger = (value, maximum = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(value) && value > 0 && value <= maximum;
const nonnegativeInteger = (value) => Number.isSafeInteger(value) && value >= 0;
const increment = (value) => Math.min(Number.MAX_SAFE_INTEGER, value + 1);

/** Inspect all own descriptors before using values; even omitted/undefined unknown keys are invalid. */
function dataRecord(value, allowed, code) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw failure(code);
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw failure(code);
  const descriptors = Object.getOwnPropertyDescriptors(value),
    keys = Reflect.ownKeys(descriptors);
  if (keys.length > allowed.length) throw failure(code);
  const result = Object.create(null);
  for (const key of keys) {
    if (typeof key !== 'string' || !allowed.includes(key) || !Object.hasOwn(descriptors[key], 'value'))
      throw failure(code);
    if (descriptors[key].value !== undefined) result[key] = descriptors[key].value;
  }
  return result;
}

export const WORKER_MEMORY_DEFAULTS = Object.freeze({
  maxOldGenerationSizeMb: 512,
  maxYoungGenerationSizeMb: 16,
  stackSizeMb: 4,
});

/** The existing per-room V8/stack limits are retained, not reduced to fit a smaller machine. */
export function readWorkerResourceLimits(value = {}) {
  const input = dataRecord(value, RESOURCE_KEYS, 'INVALID_WORKER_RESOURCE_LIMITS'),
    result = {};
  for (const key of RESOURCE_KEYS) {
    const limit = Object.hasOwn(input, key) ? input[key] : WORKER_MEMORY_DEFAULTS[key];
    if (!positiveInteger(limit, key === 'stackSizeMb' ? 64 : 2048))
      throw failure('INVALID_WORKER_RESOURCE_LIMITS', key);
    result[key] = limit;
  }
  return Object.freeze(result);
}

/** One cheap startup probe. RSS/free-memory pressure sampling belongs to the server, not this resolver. */
export function probeWorkerEnvironment() {
  const constrained = typeof process.constrainedMemory === 'function' ? process.constrainedMemory() : 0;
  return Object.freeze({
    cpuCount: availableParallelism(),
    totalMemoryMb: totalmem() / MIB,
    constrainedMemoryMb:
      typeof constrained === 'number' && Number.isFinite(constrained) && constrained > 0
        ? constrained / MIB
        : 0,
  });
}

/** Pure with an explicit environment snapshot/probe. Reservations are estimates, never an RSS cap. */
export function resolveWorkerCapacity(options, environment = probeWorkerEnvironment) {
  const input = dataRecord(
    options,
    ['maxRooms', 'resourceLimits', 'machineLimits'],
    'INVALID_WORKER_CAPACITY',
  );
  if (!positiveInteger(input.maxRooms, MAX_WORKERS)) throw failure('INVALID_WORKER_CAPACITY', 'maxRooms');
  const resourceLimits = readWorkerResourceLimits(
    Object.hasOwn(input, 'resourceLimits') ? input.resourceLimits : {},
  );
  const machine = dataRecord(
    Object.hasOwn(input, 'machineLimits') ? input.machineLimits : {},
    MACHINE_KEYS,
    'INVALID_WORKER_CAPACITY',
  );
  for (const key of ['maxWorkers', 'maxStartingWorkers'])
    if (Object.hasOwn(machine, key) && !positiveInteger(machine[key], MAX_WORKERS))
      throw failure('INVALID_WORKER_CAPACITY', key);
  if (Object.hasOwn(machine, 'memoryBudgetMb') && !positiveInteger(machine.memoryBudgetMb))
    throw failure('INVALID_WORKER_CAPACITY', 'memoryBudgetMb');
  for (const key of ['workerOverheadMb', 'parentReserveMb'])
    if (Object.hasOwn(machine, key) && !nonnegativeInteger(machine[key]))
      throw failure('INVALID_WORKER_CAPACITY', key);
  const rawEnvironment = typeof environment === 'function' ? environment() : environment;
  const values = dataRecord(rawEnvironment, ENVIRONMENT_KEYS, 'INVALID_WORKER_CAPACITY');
  const cpuCount = values.cpuCount,
    totalMemoryMb = values.totalMemoryMb,
    constrainedMemoryMb = Object.hasOwn(values, 'constrainedMemoryMb') ? values.constrainedMemoryMb : 0;
  if (
    !positiveInteger(cpuCount) ||
    typeof totalMemoryMb !== 'number' ||
    !Number.isFinite(totalMemoryMb) ||
    totalMemoryMb <= 0 ||
    totalMemoryMb > Number.MAX_SAFE_INTEGER ||
    typeof constrainedMemoryMb !== 'number' ||
    !Number.isFinite(constrainedMemoryMb) ||
    constrainedMemoryMb < 0 ||
    constrainedMemoryMb > Number.MAX_SAFE_INTEGER
  )
    throw failure('INVALID_WORKER_CAPACITY', 'environment');
  const parentReserveMb = Object.hasOwn(machine, 'parentReserveMb') ? machine.parentReserveMb : 256;
  const workerOverheadMb = Object.hasOwn(machine, 'workerOverheadMb') ? machine.workerOverheadMb : 128;
  const configuredMaxWorkers = Object.hasOwn(machine, 'maxWorkers') ? machine.maxWorkers : null;
  const configuredMaxStartingWorkers = Object.hasOwn(machine, 'maxStartingWorkers')
    ? machine.maxStartingWorkers
    : null;
  const availableMemoryMb = Math.floor(
    constrainedMemoryMb > 0 ? Math.min(totalMemoryMb, constrainedMemoryMb) : totalMemoryMb,
  );
  const perWorkerReservationMb = RESOURCE_KEYS.reduce(
    (sum, key) => sum + resourceLimits[key],
    workerOverheadMb,
  );
  if (!positiveInteger(perWorkerReservationMb))
    throw failure('INVALID_WORKER_CAPACITY', 'worker reservation');
  const automaticMemoryBudget = !Object.hasOwn(machine, 'memoryBudgetMb');
  const memoryBudgetMb = automaticMemoryBudget
    ? Math.floor(availableMemoryMb * 0.75) - parentReserveMb
    : machine.memoryBudgetMb;
  if (!positiveInteger(memoryBudgetMb) || memoryBudgetMb > availableMemoryMb - parentReserveMb)
    throw failure('WORKER_MEMORY_CAPACITY', 'Worker memory budget exceeds the available machine headroom');
  const memoryWorkerLimit = Math.floor(memoryBudgetMb / perWorkerReservationMb);
  if (!positiveInteger(memoryWorkerLimit))
    throw failure('WORKER_MEMORY_CAPACITY', 'Machine cannot reserve one configured Worker');
  const cpuWorkerLimit = Math.max(1, cpuCount - 1);
  const effectiveWorkers = Math.min(
    input.maxRooms,
    configuredMaxWorkers === null ? cpuWorkerLimit : configuredMaxWorkers,
    memoryWorkerLimit,
  );
  if (
    !positiveInteger(effectiveWorkers, MAX_WORKERS) ||
    !nonnegativeInteger(effectiveWorkers * perWorkerReservationMb)
  )
    throw failure('INVALID_WORKER_CAPACITY');
  const maxStartingWorkers = Math.min(
    effectiveWorkers,
    configuredMaxStartingWorkers === null ? 2 : configuredMaxStartingWorkers,
  );
  return Object.freeze({
    configuredRooms: input.maxRooms,
    configuredMaxWorkers,
    configuredMaxStartingWorkers,
    configuredMemoryBudgetMb: automaticMemoryBudget ? null : machine.memoryBudgetMb,
    effectiveWorkers,
    maxStartingWorkers,
    perWorkerReservationMb,
    memoryBudgetMb,
    resourceLimits,
    cpuCount,
    cpuWorkerLimit,
    memoryWorkerLimit,
    totalMemoryMb,
    constrainedMemoryMb,
    availableMemoryMb,
    parentReserveMb,
    workerOverheadMb,
    automaticMemoryBudget,
  });
}

/** Recompute every derived field rather than trusting a caller's forged or subsequently mutable profile. */
function readCapacityProfile(value) {
  const record = dataRecord(value, PROFILE_KEYS, 'INVALID_WORKER_CAPACITY');
  if (Reflect.ownKeys(record).length !== PROFILE_KEYS.length) throw failure('INVALID_WORKER_CAPACITY');
  const resources = dataRecord(record.resourceLimits, RESOURCE_KEYS, 'INVALID_WORKER_CAPACITY');
  if (Reflect.ownKeys(resources).length !== RESOURCE_KEYS.length) throw failure('INVALID_WORKER_CAPACITY');
  const machineLimits = {
    parentReserveMb: record.parentReserveMb,
    workerOverheadMb: record.workerOverheadMb,
  };
  for (const [source, target] of [
    ['configuredMaxWorkers', 'maxWorkers'],
    ['configuredMaxStartingWorkers', 'maxStartingWorkers'],
    ['configuredMemoryBudgetMb', 'memoryBudgetMb'],
  ])
    if (record[source] !== null) machineLimits[target] = record[source];
  const expected = resolveWorkerCapacity(
    { maxRooms: record.configuredRooms, resourceLimits: record.resourceLimits, machineLimits },
    {
      cpuCount: record.cpuCount,
      totalMemoryMb: record.totalMemoryMb,
      constrainedMemoryMb: record.constrainedMemoryMb,
    },
  );
  for (const key of PROFILE_KEYS)
    if (key !== 'resourceLimits' && !Object.is(record[key], expected[key]))
      throw failure('INVALID_WORKER_CAPACITY', key);
  for (const key of RESOURCE_KEYS)
    if (!Object.is(resources[key], expected.resourceLimits[key]))
      throw failure('INVALID_WORKER_CAPACITY', 'resourceLimits');
  return expected;
}

/** All phases reserve the same machine slot. The actual owner, not a timeout, must release its lease. */
export class WorkerCapacityBudget {
  #profile;
  #workers = 0;
  #peakWorkers = 0;
  #rejected = 0;
  #phases = { queued: 0, starting: 0, running: 0, closing: 0 };

  constructor(profile) {
    this.#profile = readCapacityProfile(profile);
  }
  reserve() {
    if (this.#workers >= this.#profile.effectiveWorkers) {
      this.#rejected = increment(this.#rejected);
      return null;
    }
    this.#workers++;
    this.#phases.queued++;
    this.#peakWorkers = Math.max(this.#peakWorkers, this.#workers);
    let active = true,
      phase = 'queued';
    return Object.freeze({
      get phase() {
        return phase;
      },
      get active() {
        return active;
      },
      setPhase: (next) => {
        if (!active) return false;
        const index = PHASES.indexOf(next);
        if (index < 0 || index < PHASES.indexOf(phase)) throw failure('INVALID_WORKER_PHASE');
        if (next === phase) return true;
        this.#phases[phase]--;
        this.#phases[next]++;
        phase = next;
        return true;
      },
      release: () => {
        if (!active) return false;
        active = false;
        this.#phases[phase]--;
        this.#workers--;
        phase = 'released';
        return true;
      },
    });
  }
  stats() {
    return Object.freeze({
      workers: this.#workers,
      ...this.#phases,
      peakWorkers: this.#peakWorkers,
      rejected: this.#rejected,
      maxWorkers: this.#profile.effectiveWorkers,
      configuredRooms: this.#profile.configuredRooms,
      perWorkerReservationMb: this.#profile.perWorkerReservationMb,
      reservedMemoryMb: this.#workers * this.#profile.perWorkerReservationMb,
      peakReservedMemoryMb: this.#peakWorkers * this.#profile.perWorkerReservationMb,
      memoryBudgetMb: this.#profile.memoryBudgetMb,
    });
  }
}

/** Bounded cold-start FIFO. maxQueued excludes occupied startup permits; no per-job history is retained. */
export class WorkerStartupQueue {
  #maxConcurrent;
  #maxQueued;
  #running = 0;
  #queued = 0;
  #peakRunning = 0;
  #peakQueued = 0;
  #rejected = 0;
  #head = null;
  #tail = null;
  #closed = false;
  #idlePromise = null;
  #idleResolve = null;

  constructor(options) {
    const input = dataRecord(options, ['maxConcurrent', 'maxQueued'], 'INVALID_WORKER_STARTUP_QUEUE');
    const { maxConcurrent, maxQueued } = input;
    if (
      !positiveInteger(maxConcurrent, MAX_WORKERS) ||
      !nonnegativeInteger(maxQueued) ||
      maxQueued > MAX_WORKERS
    )
      throw failure('INVALID_WORKER_STARTUP_QUEUE');
    this.#maxConcurrent = maxConcurrent;
    this.#maxQueued = maxQueued;
  }
  #refuse(code) {
    this.#rejected = increment(this.#rejected);
    return failure(code);
  }
  run(task, options = {}) {
    let input;
    try {
      input = dataRecord(options, ['isCurrent'], 'INVALID_WORKER_STARTUP_QUEUE');
    } catch {
      return Promise.reject(this.#refuse('INVALID_WORKER_STARTUP_QUEUE'));
    }
    const isCurrent = Object.hasOwn(input, 'isCurrent') ? input.isCurrent : () => true;
    if (typeof task !== 'function' || typeof isCurrent !== 'function')
      return Promise.reject(this.#refuse('INVALID_WORKER_STARTUP_QUEUE'));
    if (this.#closed) return Promise.reject(this.#refuse('WORKER_STARTUP_CLOSED'));
    const direct = this.#running < this.#maxConcurrent && this.#head === null;
    if (!direct && this.#queued >= this.#maxQueued)
      return Promise.reject(this.#refuse('WORKER_STARTUP_LIMIT'));
    return new Promise((resolve, reject) => {
      const entry = { task, isCurrent, resolve, reject, next: null };
      if (direct) this.#start(entry);
      else {
        if (this.#tail) this.#tail.next = entry;
        else this.#head = entry;
        this.#tail = entry;
        this.#queued++;
        this.#peakQueued = Math.max(this.#peakQueued, this.#queued);
      }
    });
  }
  #take() {
    const entry = this.#head;
    if (!entry) return null;
    this.#head = entry.next;
    if (!this.#head) this.#tail = null;
    entry.next = null;
    this.#queued--;
    return entry;
  }
  #start(entry) {
    this.#running++;
    this.#peakRunning = Math.max(this.#peakRunning, this.#running);
    // Reserve the permit synchronously, but check the generation/close fence immediately
    // before invoking its factory. A queued or not-yet-invoked birth never spawns after close.
    const result = Promise.resolve().then(() => {
      if (this.#closed) throw this.#refuse('WORKER_STARTUP_CLOSED');
      let current;
      try {
        current = entry.isCurrent();
      } catch (error) {
        this.#rejected = increment(this.#rejected);
        throw error;
      }
      if (current !== true) throw this.#refuse('WORKER_STARTUP_CANCELLED');
      if (this.#closed) throw this.#refuse('WORKER_STARTUP_CLOSED');
      return entry.task();
    });
    result.then(
      (value) => {
        this.#finish();
        entry.resolve(value);
      },
      (error) => {
        this.#finish();
        entry.reject(error);
      },
    );
  }
  #finish() {
    this.#running--;
    while (!this.#closed && this.#running < this.#maxConcurrent && this.#head) this.#start(this.#take());
    this.#wakeIdle();
  }
  #wakeIdle() {
    if (this.#running || this.#queued || !this.#idleResolve) return;
    const resolve = this.#idleResolve;
    this.#idleResolve = null;
    this.#idlePromise = null;
    resolve();
  }
  close() {
    if (this.#closed) return false;
    this.#closed = true;
    for (let entry; (entry = this.#take()); ) entry.reject(this.#refuse('WORKER_STARTUP_CLOSED'));
    // Already invoked factories retain their permits until their real Promise settles.
    this.#wakeIdle();
    return true;
  }
  idle() {
    if (!this.#running && !this.#queued) return Promise.resolve();
    if (!this.#idlePromise)
      this.#idlePromise = new Promise((resolve) => {
        this.#idleResolve = resolve;
      });
    return this.#idlePromise;
  }
  stats() {
    return Object.freeze({
      running: this.#running,
      queued: this.#queued,
      peakRunning: this.#peakRunning,
      peakQueued: this.#peakQueued,
      rejected: this.#rejected,
      maxConcurrent: this.#maxConcurrent,
      maxQueued: this.#maxQueued,
      closed: this.#closed,
    });
  }
}
