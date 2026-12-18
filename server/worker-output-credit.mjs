const failure = (code) => Object.assign(new Error(code), { code });
const counter = (value) => Number.isSafeInteger(value) && value >= 0;

/** Wait for real parent IPC credits, never poll or turn a full budget into a new game task.
 * Callers retain frozen packets only within this separately bounded wait queue. A send runs
 * synchronously after the final lifetime/credit check, so no unreserved grant can race a sender.
 */
export class WorkerOutputCredit {
  #limits;
  #usage;
  #queue = [];
  #bytes = 0;
  #signals = new Map();
  #draining = false;
  #closed = false;
  #priorityBurst = 0;

  constructor({
    maxMessages = 128,
    maxBytes = 32 * 1024 * 1024,
    maxWaiters = maxMessages,
    maxWaitingBytes = maxBytes,
    readUsage,
  } = {}) {
    const limits = { maxMessages, maxBytes, maxWaiters, maxWaitingBytes };
    if (
      Object.values(limits).some((value) => !counter(value) || value < 1) ||
      typeof readUsage !== 'function'
    )
      throw failure('INVALID_OUTPUT_CREDIT_OPTIONS');
    this.#limits = Object.freeze(limits);
    this.#usage = readUsage;
  }

  stats() {
    return Object.freeze({ waiters: this.#queue.length, bytes: this.#bytes, closed: this.#closed });
  }

  deliver({ bytes, current, send, signal = null, priority = false }) {
    if (
      !counter(bytes) ||
      bytes < 1 ||
      bytes > this.#limits.maxBytes ||
      typeof current !== 'function' ||
      typeof send !== 'function' ||
      typeof priority !== 'boolean' ||
      (signal !== null &&
        (typeof signal.aborted !== 'boolean' ||
          typeof signal.addEventListener !== 'function' ||
          typeof signal.removeEventListener !== 'function'))
    )
      return Promise.reject(failure('INVALID_OUTPUT_CREDIT_REQUEST'));
    if (this.#closed || signal?.aborted) return Promise.resolve(false);
    // Prune retired requests even when the live head is blocked by a full byte budget.
    this.changed();
    if (this.#closed || signal?.aborted) return Promise.resolve(false);
    if (this.#queue.length >= this.#limits.maxWaiters || bytes > this.#limits.maxWaitingBytes - this.#bytes)
      return Promise.reject(failure('WORKER_OUTPUT_WAIT_LIMIT'));
    return new Promise((resolve, reject) => {
      const entry = { bytes, current, send, signal, priority, resolve, reject };
      this.#queue.push(entry);
      this.#bytes += bytes;
      if (signal !== null) {
        let watched = this.#signals.get(signal);
        if (!watched) {
          watched = { entries: new Set(), changed: () => this.changed() };
          this.#signals.set(signal, watched);
          signal.addEventListener('abort', watched.changed, { once: true });
        }
        watched.entries.add(entry);
      }
      this.changed();
    });
  }

  #remove(index) {
    const [entry] = this.#queue.splice(index, 1);
    this.#bytes -= entry.bytes;
    if (entry.signal !== null) {
      const watched = this.#signals.get(entry.signal);
      watched.entries.delete(entry);
      if (!watched.entries.size) {
        entry.signal.removeEventListener('abort', watched.changed);
        this.#signals.delete(entry.signal);
      }
    }
    return entry;
  }

  #current(entry) {
    if (this.#closed || entry.signal?.aborted) return false;
    const live = entry.current() === true;
    return live && !this.#closed && !entry.signal?.aborted;
  }

  /** Called only by ACK/epoch/pause/lifetime changes and bounded new admission. */
  changed() {
    if (this.#closed || this.#draining) return;
    this.#draining = true;
    try {
      for (let index = 0; index < this.#queue.length; ) {
        const entry = this.#queue[index];
        try {
          const live = this.#current(entry);
          if (this.#closed || this.#queue[index] !== entry) continue;
          if (live) {
            index++;
            continue;
          }
          this.#remove(index).resolve(false);
        } catch (error) {
          if (this.#queue[index] === entry) this.#remove(index).reject(error);
        }
      }
      while (!this.#closed && this.#queue.length) {
        const priorityIndex = this.#queue.findIndex((entry) => entry.priority === true);
        const normalIndex = this.#queue.findIndex((entry) => entry.priority !== true);
        const index =
          priorityIndex >= 0 && (this.#priorityBurst < 4 || normalIndex < 0)
            ? priorityIndex
            : normalIndex;
        const entry = this.#queue[index];
        let usage;
        try {
          usage = this.#usage();
          if (
            !counter(usage?.messages) ||
            !counter(usage?.bytes) ||
            usage.messages > this.#limits.maxMessages ||
            usage.bytes > this.#limits.maxBytes
          )
            throw failure('INVALID_OUTPUT_CREDIT_USAGE');
          if (this.#closed || this.#queue[index] !== entry) continue;
          const live = this.#current(entry);
          if (this.#closed || this.#queue[index] !== entry) continue;
          if (!live) {
            this.#remove(index).resolve(false);
            continue;
          }
        } catch (error) {
          if (this.#queue[index] === entry) this.#remove(index).reject(error);
          continue;
        }
        if (usage.messages >= this.#limits.maxMessages || entry.bytes > this.#limits.maxBytes - usage.bytes)
          break;
        this.#remove(index);
        try {
          if (entry.priority === true) this.#priorityBurst = Math.min(4, this.#priorityBurst + 1);
          else this.#priorityBurst = 0;
          const accepted = entry.send();
          if (typeof accepted !== 'boolean') {
            if (accepted && typeof accepted.then === 'function') Promise.resolve(accepted).catch(() => {});
            throw failure('ASYNC_OUTPUT_CREDIT_SEND');
          }
          entry.resolve(accepted);
        } catch (error) {
          entry.reject(error);
        }
      }
    } finally {
      this.#draining = false;
    }
  }

  /** Reserved direct cancellation: it cannot wait behind a held Host/RPC/checkpoint task. */
  close() {
    if (this.#closed) return false;
    this.#closed = true;
    while (this.#queue.length) this.#remove(0).resolve(false);
    return true;
  }
}
