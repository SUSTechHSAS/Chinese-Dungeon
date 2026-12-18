/**
 * Client side of protocol v2 (see docs/protocol.md). It is opt-in: until the server announces
 * `protocol >= 2` (in initGame), every message stays exactly as v1535 sent it, so a v1 server keeps
 * working. Once enabled, each playerAction carries
 *   protocol  the protocol version,
 *   seq       a per-session sequence number (also the idempotency key for retries),
 *   ackRev    the last world revision this client applied,
 * and the client tracks the server's `rev` stamps: a gap triggers one requestResync, and
 * actionAck / actionRejected settle the pending action with that seq.
 */
export const PROTOCOL_VERSION = 2;

/** Every playerAction type the client sends (docs/protocol.md lists the payload of each). */
export const ACTION_TYPES = Object.freeze([
  'move',
  'wait',
  'interact',
  'useItem',
  'developer',
  'equip',
  'drop',
  'sortInventory',
  'switchPage',
  'buy',
  'sell',
  'giveItem',
  'toggleSwitch',
  'placeItemAction',
  'repairItemAction',
  'wishingWellTradeAction',
  'confirmAction',
  'finishUpgrade',
  'requestFloor',
  'fuseAdd',
  'fuseRemove',
  'fuseExec',
  'selfDestruct',
  'teleportPoint',
  'useSniper',
  'useTranslocate',
  // Protocol v2 party actions (features/network/party.js).
  'ping',
  'emote',
  'chat',
  'tradeOffer',
  'tradeRespond',
]);

export class ClientProtocol {
  #seq = 0;
  #pending = new Map();
  #settled = new Map();
  #snapshotSeq = -1;
  #maxPending;
  #resyncRequestedAt = null;

  constructor(events, { maxPending = 256 } = {}) {
    if (!Number.isSafeInteger(maxPending) || maxPending < 1)
      throw new RangeError('Invalid pending action limit');
    this.events = events;
    this.#maxPending = maxPending;
    this.version = 1;
    this.revision = null;
  }

  get enabled() {
    return this.version >= PROTOCOL_VERSION;
  }

  /** The seq given to the most recently stamped action. */
  get lastSeq() {
    return this.#seq;
  }

  get pendingCount() {
    return this.#pending.size;
  }

  pendingTypeCount(type, limit = Infinity) {
    let count = 0;
    for (const action of this.#pending.values()) {
      if (action.type === type && ++count >= limit) break;
    }
    return count;
  }

  get snapshotSeq() {
    return this.#snapshotSeq;
  }

  /** Only GameSession's verified same-ticket resume may supply this monotonic sequence base.
   * It is not a snapshot, version upgrade or confirmation of any old action. */
  adoptSessionSequenceBase(seq) {
    if (!Number.isSafeInteger(seq) || seq < this.#seq || seq < 0) return false;
    this.#seq = seq;
    this.#pending.clear();
    this.#settled.clear();
    this.#snapshotSeq = -1;
    this.#resyncRequestedAt = null;
    this.revision = null;
    return true;
  }

  cancel(seq) {
    return this.#pending.delete(seq);
  }

  enable(version) {
    if (!Number.isSafeInteger(version) || version < PROTOCOL_VERSION) return false;
    if (this.enabled) return true;
    this.version = PROTOCOL_VERSION;
    this.events?.emit('protocol:enabled', { version: this.version });
    return true;
  }

  /** A copy of the action with the envelope fields; the caller's object is not modified. */
  stamp(action) {
    if (!this.enabled || action === null || typeof action !== 'object') return action;
    if (this.#pending.size >= this.#maxPending || this.#seq >= Number.MAX_SAFE_INTEGER) return null;
    const stamped = { ...action, protocol: this.version, seq: ++this.#seq, ackRev: this.revision };
    this.#pending.set(stamped.seq, stamped);
    return stamped;
  }

  /**
   * Note the server's revision stamp on an incoming update. Returns the revision a resync should
   * start from when this update skipped one or more revisions, otherwise null.
   */
  observeRevision(rev) {
    if (!this.enabled || !Number.isSafeInteger(rev) || rev < 0) return null;
    const previous = this.revision;
    if (previous !== null && rev <= previous) return null; // duplicate or reordered: already applied
    if (previous !== null && rev > previous + 1) {
      // Ask once per gap; the resync reply brings the client to the server's revision.
      if (this.#resyncRequestedAt === previous) return null;
      this.#resyncRequestedAt = previous;
      this.events?.emit('protocol:gap', { from: previous, to: rev });
      return previous;
    }
    this.revision = rev;
    this.#resyncRequestedAt = null;
    return null;
  }

  /** A full snapshot (initGame, floorSwitch, resync) resets the revision to the server's. */
  adoptRevision(rev) {
    if (!this.enabled || (rev !== null && (!Number.isSafeInteger(rev) || rev < 0))) return;
    this.revision = rev;
    this.#resyncRequestedAt = null;
  }

  knows(seq) {
    return Number.isSafeInteger(seq) && (this.#pending.has(seq) || this.#settled.has(seq));
  }

  /** Pending, rather than merely remembered, actions need a connection-owned confirmation timer. */
  isPending(seq) {
    return this.#pending.has(seq);
  }

  #settle(seq, status) {
    const previous = this.#settled.get(seq);
    const action = this.#pending.get(seq) ?? previous?.action ?? null;
    if (!action) return null;
    this.#pending.delete(seq);
    this.#settled.set(seq, { action, status: previous?.status === 'rejected' ? 'rejected' : status });
    while (this.#settled.size > this.#maxPending) this.#settled.delete(this.#settled.keys().next().value);
    return action;
  }

  /** An acknowledgement is not world state; its rev must never commit a missing update. */
  acknowledge({ seq } = {}) {
    return this.#settle(seq, 'acknowledged');
  }

  /** selfUpdate acknowledges every earlier processed intent, not only the last move. */
  acknowledgeThrough(seq) {
    if (!Number.isSafeInteger(seq) || seq < 0 || seq > this.#seq) return;
    for (const pendingSeq of this.#pending.keys()) {
      if (pendingSeq > seq) break;
      this.#settle(pendingSeq, 'acknowledged');
    }
  }

  reject({ seq, code, message } = {}) {
    if (!this.knows(seq) || this.#settled.get(seq)?.status === 'rejected') return null;
    const action = this.#settle(seq, 'rejected');
    this.events?.emit('protocol:rejected', { seq, code, message, action });
    return action;
  }

  discardPending(reason) {
    if (reason === 'snapshot') this.#snapshotSeq = this.#seq;
    const count = this.#pending.size;
    this.#pending.clear();
    this.#settled.clear();
    if (count) this.events?.emit('protocol:cancelled', { reason, count });
  }

  /** Connection-local seq/revision/negotiation may not leak into another socket or server. */
  reset(reason = 'connection') {
    this.discardPending(reason);
    this.#seq = 0;
    this.#snapshotSeq = -1;
    this.#resyncRequestedAt = null;
    this.revision = null;
    this.version = 1;
    this.events?.emit('protocol:reset', { reason });
  }
}
