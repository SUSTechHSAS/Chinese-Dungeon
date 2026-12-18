import { performance } from 'node:perf_hooks';

export const WORKER_RPC_SLICE_DEFAULTS = Object.freeze({ maxRpcBatch: 8, rpcSliceMs: 2 });
export const WORKER_RPC_SLICE_MAXIMUMS = Object.freeze({ maxRpcBatch: 64, rpcSliceMs: 16 });

const option = (value, name) => {
  if (!Number.isSafeInteger(value) || value < 1 || value > WORKER_RPC_SLICE_MAXIMUMS[name])
    throw Object.assign(new RangeError('Invalid worker RPC slice option: ' + name), {
      code: 'INVALID_WORKER_OPTION',
    });
  return value;
};
const increment = (value) => Math.min(Number.MAX_SAFE_INTEGER, value + 1);

/** A cooperative boundary between settled tasks, never a deadline or a gameplay executor. */
export class WorkerRpcSlice {
  #maxRpcBatch;
  #rpcSliceMs;
  #now;
  #started = null;
  #tasks = 0;
  #processed = 0;
  #departures = 0;
  #yields = 0;
  #peakTasks = 0;

  constructor({
    maxRpcBatch = WORKER_RPC_SLICE_DEFAULTS.maxRpcBatch,
    rpcSliceMs = WORKER_RPC_SLICE_DEFAULTS.rpcSliceMs,
    now = () => performance.now(),
  } = {}) {
    this.#maxRpcBatch = option(maxRpcBatch, 'maxRpcBatch');
    this.#rpcSliceMs = option(rpcSliceMs, 'rpcSliceMs');
    if (typeof now !== 'function') throw new TypeError('A worker RPC clock is required');
    this.#now = now;
  }

  #time() {
    const value = this.#now();
    if (!Number.isFinite(value)) throw new TypeError('Worker RPC clock must be finite');
    return value;
  }

  begin() {
    this.#started = this.#time();
    this.#tasks = 0;
  }

  /** Input credits are released by the caller only after its actual promise settles. */
  completeTask(rpc = true) {
    if (this.#started === null) throw new Error('Worker RPC slice has not begun');
    if (rpc) this.#processed = increment(this.#processed);
    else this.#departures = increment(this.#departures);
    this.#tasks++;
    this.#peakTasks = Math.max(this.#peakTasks, this.#tasks);
  }

  get remainingTasks() {
    return this.#maxRpcBatch - this.#tasks;
  }

  yieldRequired(hasMore) {
    // An empty, closing or held queue returns to its event loop without a redundant tail hop.
    if (!hasMore || this.#started === null || this.#tasks === 0) return false;
    const time = this.#time();
    return (
      this.#tasks >= this.#maxRpcBatch || time < this.#started || time - this.#started >= this.#rpcSliceMs
    );
  }

  /** Count a yield only after the caller's real setImmediate continuation has completed. */
  yielded() {
    if (this.#started === null) throw new Error('Worker RPC slice has not begun');
    this.#yields = increment(this.#yields);
    this.begin();
  }

  end() {
    this.#started = null;
    this.#tasks = 0;
  }

  stats() {
    return Object.freeze({
      processed: this.#processed,
      departures: this.#departures,
      yields: this.#yields,
      peakTasks: this.#peakTasks,
      maxRpcBatch: this.#maxRpcBatch,
      rpcSliceMs: this.#rpcSliceMs,
    });
  }
}
