/** A bounded out-of-order inbox. Contiguous messages never need serialization or a buffer entry. */
export class RevisionBuffer {
  #entries = new Map();
  #bound = new Map();
  #boundCount = 0;
  #bytes = 0;

  constructor({ maxBufferedMessages = 256, maxBufferedBytes = 4 * 1024 * 1024 } = {}) {
    for (const value of [maxBufferedMessages, maxBufferedBytes])
      if (!Number.isSafeInteger(value) || value < 1) throw new RangeError('Invalid revision buffer limit');
    this.maxMessages = maxBufferedMessages;
    this.maxBytes = maxBufferedBytes;
  }

  get size() {
    return this.#entries.size + this.#boundCount;
  }
  get bytes() {
    return this.#bytes;
  }
  get highestRevision() {
    return this.size ? Math.max(...this.#entries.keys(), ...this.#bound.keys()) : null;
  }
  has(revision) {
    return this.#entries.has(revision);
  }

  add(revision, message) {
    if (this.#entries.has(revision)) return true;
    if (this.size >= this.maxMessages) return false;
    let bytes;
    try {
      // Socket payloads are JSON. Count UTF-16 storage conservatively, only on the exceptional gap path.
      bytes = JSON.stringify([message.event, message.args]).length * 2;
    } catch {
      return false;
    }
    if (bytes > this.maxBytes - this.#bytes) return false;
    this.#entries.set(revision, { message, bytes });
    this.#bytes += bytes;
    return true;
  }

  /** Several presentation messages may depend on one state revision; none replaces its state slot. */
  addBound(revision, message) {
    if (this.size >= this.maxMessages) return false;
    let bytes;
    try {
      bytes = JSON.stringify([message.event, message.args]).length * 2;
    } catch {
      return false;
    }
    if (bytes > this.maxBytes - this.#bytes) return false;
    let bucket = this.#bound.get(revision);
    if (!bucket) {
      bucket = { entries: [], head: 0 };
      this.#bound.set(revision, bucket);
    }
    bucket.entries.push({ message, bytes });
    this.#boundCount++;
    this.#bytes += bytes;
    return true;
  }

  takeBound(revision) {
    const bucket = this.#bound.get(revision);
    if (!bucket) return null;
    const entry = bucket.entries[bucket.head];
    bucket.entries[bucket.head++] = null;
    if (bucket.head === bucket.entries.length) this.#bound.delete(revision);
    this.#boundCount--;
    this.#bytes -= entry.bytes;
    return entry.message;
  }

  take(revision) {
    const entry = this.#entries.get(revision);
    if (!entry) return null;
    this.#entries.delete(revision);
    this.#bytes -= entry.bytes;
    return entry.message;
  }

  discardThrough(revision) {
    for (const key of this.#entries.keys()) if (key <= revision) this.take(key);
  }

  discardBoundBefore(revision) {
    for (const key of this.#bound.keys()) if (key < revision) while (this.takeBound(key)) {}
  }

  clearState() {
    for (const key of this.#entries.keys()) this.take(key);
  }

  clearBound() {
    for (const key of this.#bound.keys()) while (this.takeBound(key)) {}
  }

  clear() {
    this.#entries.clear();
    this.#bound.clear();
    this.#boundCount = 0;
    this.#bytes = 0;
  }
}
