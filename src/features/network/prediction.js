/** Replay unacknowledged movement using running totals, without rescanning it on every update. */
export class MovePrediction {
  #pending = [];
  #head = 0;
  #dx = 0;
  #dy = 0;
  #lastSeq = 0;
  #lastAck = -1;
  #snapshotBarrier = -1;

  constructor(limit = 256) {
    if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('Invalid prediction limit');
    this.limit = limit;
  }

  get size() {
    return this.#pending.length - this.#head;
  }

  /** False asks the application for a snapshot; no unconfirmed displacement is silently lost. */
  record(seq, dx, dy) {
    if (
      !Number.isSafeInteger(seq) ||
      seq <= this.#lastSeq ||
      seq <= this.#lastAck ||
      !Number.isFinite(dx) ||
      !Number.isFinite(dy) ||
      this.size >= this.limit
    )
      return false;
    this.#pending.push({ seq, dx, dy });
    this.#lastSeq = seq;
    this.#dx += dx;
    this.#dy += dy;
    return true;
  }

  /** null means an older unversioned position acknowledgement must not rewind the player. */
  reconcile(position, ackSeq, { versioned = false } = {}) {
    if (
      !Number.isSafeInteger(ackSeq) ||
      ackSeq < 0 ||
      ackSeq < this.#lastAck ||
      (!versioned && ackSeq <= this.#snapshotBarrier)
    )
      return null;
    this.#lastAck = ackSeq;
    while (this.#head < this.#pending.length && this.#pending[this.#head].seq <= ackSeq) {
      const move = this.#pending[this.#head++];
      this.#dx -= move.dx;
      this.#dy -= move.dy;
    }
    if (this.#head > 64 && this.#head * 2 >= this.#pending.length) {
      this.#pending = this.#pending.slice(this.#head);
      this.#head = 0;
    }
    return { x: position.x + this.#dx, y: position.y + this.#dy };
  }

  clear(snapshotBarrier = -1) {
    this.#pending = [];
    this.#head = 0;
    this.#dx = 0;
    this.#dy = 0;
    this.#lastSeq = Math.max(0, snapshotBarrier);
    this.#lastAck = -1;
    this.#snapshotBarrier = snapshotBarrier;
  }
}
