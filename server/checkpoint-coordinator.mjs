import { RoomWorkBudget } from './resource-budget.mjs';

const failure = (code) => Object.assign(new Error(code), { code });

/** One local savepoint at a time. Admission and lifecycle holds are bounded, not offline mailboxes. */
export class CheckpointCoordinator {
  #active = false;
  #queue = [];
  #bytes = 0;
  #normal = 0;
  #lifecycle = 0;
  #owners = new Map();
  #limits;
  #budget;
  #releasing = false;

  constructor({
    maxTasks = 2048,
    maxBytes = 64 * 1024 * 1024,
    maxTasksPerOwner = 128,
    maxLifecycleTasks = 512,
    budget = null,
  } = {}) {
    const limits = { maxTasks, maxBytes, maxTasksPerOwner, maxLifecycleTasks };
    if (Object.values(limits).some((value) => !Number.isSafeInteger(value) || value < 1))
      throw failure('INVALID_CHECKPOINT_HOLD_LIMIT');
    if (budget !== null && !(budget instanceof RoomWorkBudget)) throw failure('INVALID_CHECKPOINT_BUDGET');
    this.#limits = Object.freeze(limits);
    this.#budget = budget;
  }
  get active() {
    return this.#active;
  }
  ownerCount(owner) {
    return this.#owners.get(owner) ?? 0;
  }
  stats() {
    return Object.freeze({
      active: this.#active,
      tasks: this.#normal,
      lifecycleTasks: this.#lifecycle,
      bytes: this.#bytes,
    });
  }
  begin() {
    if (this.#active || this.#releasing) throw failure('CHECKPOINT_BUSY');
    this.#active = true;
  }
  defer(owner, run, { bytes = 0, lifecycle = false } = {}) {
    if (!this.#active || typeof run !== 'function' || !Number.isSafeInteger(bytes) || bytes < 0) return false;
    if (
      lifecycle
        ? this.#lifecycle >= this.#limits.maxLifecycleTasks
        : this.#normal >= this.#limits.maxTasks || this.ownerCount(owner) >= this.#limits.maxTasksPerOwner
    )
      return false;
    if (bytes > this.#limits.maxBytes - this.#bytes) return false;
    // Lifecycle slots are separately reserved. A full gameplay queue cannot discard a departure.
    const lease = this.#budget?.reserve(owner?.resourceScope ?? null, { tasks: lifecycle ? 0 : 1, bytes });
    if (this.#budget && !lease) return false;
    this.#queue.push({ owner, run, bytes, lifecycle, lease });
    this.#bytes += bytes;
    if (lifecycle) this.#lifecycle++;
    else {
      this.#normal++;
      this.#owners.set(owner, this.ownerCount(owner) + 1);
    }
    return true;
  }
  cancel(owner) {
    for (const entry of this.#queue) if (entry.owner === owner) entry.run = null;
  }
  /** Release synchronous admission in original order; execution retains the transport's own FIFO. */
  release(onError = () => {}) {
    if (!this.#active) return false;
    this.#active = false;
    const queue = this.#queue;
    this.#queue = [];
    this.#releasing = true;
    try {
      for (const entry of queue) {
        // Transfer one reservation at a time. Later held entries remain charged during reentry.
        this.#bytes -= entry.bytes;
        if (entry.lifecycle) this.#lifecycle--;
        else {
          this.#normal--;
          const count = this.ownerCount(entry.owner) - 1;
          if (count) this.#owners.set(entry.owner, count);
          else this.#owners.delete(entry.owner);
        }
        if (entry.lease) this.#budget.release(entry.lease);
        if (!entry.run) continue;
        try {
          entry.run();
        } catch (error) {
          try {
            onError(error);
          } catch {}
        }
      }
    } finally {
      this.#releasing = false;
    }
    return true;
  }
}
