const invalid = () =>
  Object.assign(new TypeError('Invalid session expiry'), { code: 'INVALID_SESSION_TIME' });
const timestamp = (value) => Number.isSafeInteger(value) && value >= 0;
const increment = (value) => Math.min(Number.MAX_SAFE_INTEGER, value + 1);

/** One removable heap node per detached ticket. No lazy tombstones, bearer tokens or wire data.
 * A private registration ordinal makes equal deadlines deterministic across detach/reclaim. */
export class SessionExpiryIndex {
  #heap = [];
  #positions = new Map();
  #nextOrder = 0n;
  #checks = 0;
  #popped = 0;

  add(record, expiresAt, order = undefined) {
    if (
      !record ||
      typeof record !== 'object' ||
      !timestamp(expiresAt) ||
      (order !== undefined && (typeof order !== 'bigint' || order < 0n))
    )
      throw invalid();
    const index = this.#positions.get(record);
    if (index !== undefined) {
      const entry = this.#heap[index];
      entry.expiresAt = expiresAt;
      if (order !== undefined) entry.order = order;
      this.#down(this.#up(index));
      return;
    }
    const entry = { record, expiresAt, order: order ?? this.#nextOrder++ };
    const last = this.#heap.length;
    this.#heap.push(entry);
    this.#positions.set(record, last);
    this.#up(last);
  }

  remove(record) {
    const index = this.#positions.get(record);
    if (index === undefined) return false;
    this.#positions.delete(record);
    const last = this.#heap.pop();
    if (index < this.#heap.length) {
      this.#heap[index] = last;
      this.#positions.set(last.record, index);
      this.#down(this.#up(index));
    }
    return true;
  }

  popExpired(now) {
    if (!timestamp(now)) throw invalid();
    this.#checks = increment(this.#checks);
    const first = this.#heap[0];
    if (!first || first.expiresAt > now) return null;
    this.remove(first.record);
    this.#popped = increment(this.#popped);
    return Object.freeze({ record: first.record, expiresAt: first.expiresAt });
  }

  clear() {
    this.#heap.length = 0;
    this.#positions.clear();
  }

  stats() {
    return Object.freeze({
      size: this.#heap.length,
      nextExpiresAt: this.#heap[0]?.expiresAt ?? null,
      checks: this.#checks,
      popped: this.#popped,
    });
  }

  #before(left, right) {
    return left.expiresAt === right.expiresAt ? left.order < right.order : left.expiresAt < right.expiresAt;
  }
  #swap(left, right) {
    const entry = this.#heap[left];
    this.#heap[left] = this.#heap[right];
    this.#heap[right] = entry;
    this.#positions.set(this.#heap[left].record, left);
    this.#positions.set(this.#heap[right].record, right);
  }
  #up(index) {
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (!this.#before(this.#heap[index], this.#heap[parent])) break;
      this.#swap(index, parent);
      index = parent;
    }
    return index;
  }
  #down(index) {
    for (;;) {
      const left = index * 2 + 1;
      if (left >= this.#heap.length) return;
      const right = left + 1;
      const first =
        right < this.#heap.length && this.#before(this.#heap[right], this.#heap[left]) ? right : left;
      if (!this.#before(this.#heap[first], this.#heap[index])) return;
      this.#swap(index, first);
      index = first;
    }
  }
}
