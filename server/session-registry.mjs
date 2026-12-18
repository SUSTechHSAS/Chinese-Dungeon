import { createHash, randomBytes } from 'node:crypto';
import { SessionExpiryIndex } from './session-expiry-index.mjs';

export const SESSION_RESUME_MARKER = 'session-resume-v1';
// Persistent identities never enter the expiry heap. This finite wire value keeps
// old checkpoint readers valid; the trusted saved policy, not this value, disables expiry.
export const PERSISTENT_SESSION_EXPIRY = Number.MAX_SAFE_INTEGER;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const TOKEN_DIGEST = /^[0-9a-f]{64}$/;
const TOKEN_DOMAIN = 'chinese-dungeon-session-resume-v1\0';
const NAMESPACE = /^\/[\w-]{0,40}$/;
const SESSION_FIELDS = Object.freeze([
  'connection',
  'namespace',
  'playerId',
  'tokenDigest',
  'expiresAt',
  'resumeTokens',
  'resumeAt',
]);
const failure = (code) => Object.assign(new Error(code), { code });
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const identity = (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
const tokenDigest = (token) => createHash('sha256').update(TOKEN_DOMAIN).update(token, 'utf8').digest('hex');
const namespaceFilter = (namespace) => {
  if (namespace !== null && (typeof namespace !== 'string' || !NAMESPACE.test(namespace)))
    throw failure('INVALID_SESSION_NAMESPACE');
};

function sessionEntries(entries, maximum) {
  if (
    !Array.isArray(entries) ||
    entries.length > maximum ||
    Reflect.ownKeys(entries).length !== entries.length + 1
  )
    throw failure('INVALID_SESSION_IMPORT');
  const connections = new Set(),
    digests = new Set(),
    players = new Map();
  const copies = [];
  for (let index = 0; index < entries.length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(entries, String(index));
    const entry = descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : null;
    if (
      !entry ||
      typeof entry !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(entry)) ||
      Reflect.ownKeys(entry).length !== SESSION_FIELDS.length ||
      SESSION_FIELDS.some((field) => {
        const property = Object.getOwnPropertyDescriptor(entry, field);
        return !property || !Object.hasOwn(property, 'value');
      })
    )
      throw failure('INVALID_SESSION_IMPORT');
    if (
      !identity(entry.connection) ||
      typeof entry.namespace !== 'string' ||
      !NAMESPACE.test(entry.namespace) ||
      !identity(entry.playerId) ||
      typeof entry.tokenDigest !== 'string' ||
      !TOKEN_DIGEST.test(entry.tokenDigest) ||
      !counter(entry.expiresAt) ||
      typeof entry.resumeTokens !== 'number' ||
      !Number.isFinite(entry.resumeTokens) ||
      entry.resumeTokens < 0 ||
      entry.resumeTokens > 8 ||
      !counter(entry.resumeAt)
    )
      throw failure('INVALID_SESSION_IMPORT');
    let roomPlayers = players.get(entry.namespace);
    if (!roomPlayers) players.set(entry.namespace, (roomPlayers = new Set()));
    if (
      connections.has(entry.connection) ||
      digests.has(entry.tokenDigest) ||
      roomPlayers.has(entry.playerId)
    )
      throw failure('DUPLICATE_SESSION');
    connections.add(entry.connection);
    digests.add(entry.tokenDigest);
    roomPlayers.add(entry.playerId);
    copies.push(Object.freeze(Object.fromEntries(SESSION_FIELDS.map((field) => [field, entry[field]]))));
  }
  return Object.freeze(copies);
}

/** Bounded room-owned tickets. Digest-only export belongs to a joint world/Host savepoint, not a mailbox. */
export class ServerSessionRegistry {
  #records = new Map();
  #tokens = new Map();
  #names = new Map();
  #expiry = new SessionExpiryIndex();
  #expiryOrder = new WeakMap();
  #nextOrder = 0n;
  #retiringCount = 0;
  #detachedCount = 0;
  #persistentNames;
  #max;
  #grace;
  #now;
  #retire;
  #onError;
  #closed = false;
  #importing = false;

  constructor({
    maxSessions = 256,
    graceMs = 30000,
    persistentNames = false,
    now = () => Date.now(),
    onRetire,
    onError = () => {},
  }) {
    if (
      !Number.isSafeInteger(maxSessions) ||
      maxSessions < 1 ||
      maxSessions > 100000 ||
      !Number.isSafeInteger(graceMs) ||
      graceMs < 1 ||
      graceMs > 600000 ||
      typeof persistentNames !== 'boolean' ||
      [now, onRetire, onError].some((port) => typeof port !== 'function')
    )
      throw failure('INVALID_SESSION_OPTIONS');
    this.#max = maxSessions;
    this.#grace = graceMs;
    this.#persistentNames = persistentNames;
    this.#now = now;
    this.#retire = onRetire;
    this.#onError = onError;
  }

  get graceMs() {
    return this.#grace;
  }
  get persistentNames() {
    return this.#persistentNames;
  }
  hasName(name, namespace) {
    return this.#persistentNames && this.#names.has(this.#nameKey(namespace, name));
  }
  /** Admission may wait for cleanup, but must never steal its still-reserved nickname. */
  pendingNameRetirement(name, namespace) {
    const record = this.#persistentNames && this.#names.get(this.#nameKey(namespace, name));
    return record?.phase === 'retiring' ? record.retirement : null;
  }
  #nameKey(namespace, name) {
    return namespace + '\0' + name;
  }
  #report(error) {
    try {
      this.#onError(error);
    } catch {
      /* Diagnostics cannot extend a ticket. */
    }
  }
  #current(record) {
    return !!record && this.#records.get(record.connection) === record && record.phase !== 'retiring';
  }
  #time() {
    const now = this.#now();
    if (!counter(now)) throw failure('INVALID_SESSION_TIME');
    return now;
  }
  #sweepAt(now) {
    let entry;
    while ((entry = this.#expiry.popExpired(now)) !== null) {
      const record = entry.record;
      if (this.#current(record) && record.phase === 'detached' && now >= record.expiresAt)
        void this.retire(record, 'SESSION_EXPIRED');
    }
  }

  reserve(connection, namespace, owner, handle, name = null) {
    if (this.#closed) throw failure('SERVER_CLOSED');
    if (this.#importing) throw failure('SESSION_IMPORT_IN_PROGRESS');
    const now = this.#time();
    if (!counter(now + this.#grace)) throw failure('INVALID_SESSION_TIME');
    this.#sweepAt(now);
    if (this.#persistentNames) {
      if (!identity(name) || typeof namespace !== 'string' || !NAMESPACE.test(namespace))
        throw failure('INVALID_PLAYER_NAME');
      const existing = this.#names.get(this.#nameKey(namespace, name));
      if (existing)
        throw failure(
          existing.phase === 'retiring' || !existing.resumable ? 'SESSION_PENDING' : 'SESSION_IN_USE',
        );
    }
    if (this.#records.size >= this.#max) throw failure('SESSION_LIMIT');
    if (this.#records.has(connection)) throw failure('DUPLICATE_SESSION');
    let token, digest;
    do {
      token = randomBytes(32).toString('base64url');
      digest = tokenDigest(token);
    } while (this.#tokens.has(digest));
    const record = {
      connection,
      namespace,
      name,
      handle,
      owner,
      token,
      tokenDigest: digest,
      resumable: false,
      phase: 'attached',
      expiresAt: Infinity,
      chain: Promise.resolve(),
      room: null,
      playerId: null,
      resumeTokens: 8,
      resumeAt: now,
      retirement: null,
    };
    this.#expiryOrder.set(record, this.#nextOrder++);
    this.#records.set(connection, record);
    if (this.#persistentNames) this.#names.set(this.#nameKey(namespace, name), record);
    return record;
  }

  enable(record) {
    if (!this.#current(record) || record.phase !== 'attached') return false;
    if (this.#persistentNames && record.playerId !== record.name) throw failure('INVALID_PLAYER_NAME');
    record.resumable = true;
    this.#tokens.set(record.tokenDigest, record);
    return true;
  }

  claim(token, namespace, owner) {
    if (this.#closed) throw failure('SERVER_CLOSED');
    if (this.#importing) throw failure('SESSION_IMPORT_IN_PROGRESS');
    if (typeof token !== 'string' || !TOKEN.test(token)) throw failure('INVALID_SESSION');
    const record = this.#tokens.get(tokenDigest(token));
    if (!this.#current(record) || !record.resumable || record.namespace !== namespace)
      throw failure('INVALID_SESSION');
    if (record.phase !== 'detached' || record.owner) throw failure('SESSION_IN_USE');
    const now = this.#time();
    if (now >= record.expiresAt) {
      void this.retire(record, 'SESSION_EXPIRED');
      throw failure('SESSION_EXPIRED');
    }
    return this.#attach(record, owner, token, now);
  }

  /** A fresh page needs no previous bearer. Never take over an already online nickname. */
  claimName(name, namespace, owner) {
    if (this.#closed) throw failure('SERVER_CLOSED');
    if (this.#importing) throw failure('SESSION_IMPORT_IN_PROGRESS');
    if (!this.#persistentNames || !identity(name)) throw failure('INVALID_PLAYER_NAME');
    const record = this.#names.get(this.#nameKey(namespace, name));
    if (!record) return null;
    if (!this.#current(record) || !record.resumable) throw failure('SESSION_PENDING');
    if (record.phase !== 'detached' || record.owner) throw failure('SESSION_IN_USE');
    let token, digest;
    do {
      token = randomBytes(32).toString('base64url');
      digest = tokenDigest(token);
    } while (this.#tokens.has(digest));
    const claimed = this.#attach(record, owner, token, this.#time());
    this.#tokens.delete(record.tokenDigest);
    record.tokenDigest = digest;
    this.#tokens.set(digest, record);
    return claimed;
  }

  #attach(record, owner, token, now) {
    record.resumeTokens = Math.min(8, record.resumeTokens + (Math.max(0, now - record.resumeAt) * 4) / 1000);
    record.resumeAt = Math.max(record.resumeAt, now);
    if (record.resumeTokens < 1) throw failure('RESUME_RATE_LIMITED');
    record.resumeTokens--;
    this.#expiry.remove(record);
    this.#detachedCount--;
    // An imported record never stores a bearer until its actual holder successfully claims it.
    record.token = token;
    record.owner = owner;
    record.phase = 'attached';
    record.expiresAt = Infinity;
    return record;
  }

  route(connection) {
    const record = this.#records.get(connection);
    return this.#current(record) && record.phase === 'attached' ? record.owner : null;
  }

  detach(record, owner, { retain = true, code = 'DISCONNECTED' } = {}) {
    if (!this.#current(record) || record.phase !== 'attached' || record.owner !== owner) return false;
    if (retain && record.resumable && !this.#closed) {
      const expiresAt = this.#persistentNames ? Infinity : this.#time() + this.#grace;
      if (!this.#persistentNames) {
        if (!counter(expiresAt)) throw failure('INVALID_SESSION_TIME');
        this.#expiry.add(record, expiresAt, this.#expiryOrder.get(record));
      }
      record.owner = null;
      record.phase = 'detached';
      record.expiresAt = expiresAt;
      this.#detachedCount++;
      return true;
    }
    record.owner = null;
    void this.retire(record, code);
    return false;
  }

  retire(record, code = 'SESSION_CLOSED') {
    if (record?.retirement) return record.retirement;
    if (!this.#current(record)) return Promise.resolve(false);
    this.#expiry.remove(record);
    if (record.phase === 'detached') this.#detachedCount--;
    record.phase = 'retiring';
    this.#retiringCount++;
    record.owner = null;
    this.#tokens.delete(record.tokenDigest);
    // A pending native operation retains this bounded reservation until cleanup actually settles.
    record.retirement = Promise.resolve()
      .then(() => this.#retire(record, code))
      .catch((error) => {
        this.#report(error);
      })
      .finally(() => {
        if (this.#records.get(record.connection) === record) {
          this.#records.delete(record.connection);
          this.#retiringCount--;
          const key = this.#nameKey(record.namespace, record.name);
          if (this.#names.get(key) === record) this.#names.delete(key);
        }
        record.room = null;
      });
    return record.retirement;
  }

  retireRoom(namespace, generation, code) {
    for (const record of this.#records.values())
      if (record.namespace === namespace && record.handle.generation === generation)
        void this.retire(record, code);
  }

  sweep() {
    this.#sweepAt(this.#time());
  }

  /** Pure DTO capture. The caller first stops ingress/ticks and drains delivery, session and Host work. */
  exportSessions({ namespace = null, capturedAt = this.#now() } = {}) {
    if (this.#closed) throw failure('SERVER_CLOSED');
    if (this.#importing) throw failure('SESSION_IMPORT_IN_PROGRESS');
    namespaceFilter(namespace);
    if (!counter(capturedAt) || !counter(capturedAt + this.#grace)) throw failure('INVALID_SESSION_TIME');
    const entries = [];
    for (const record of this.#records.values()) {
      if (namespace !== null && record.namespace !== namespace) continue;
      if (
        !record.resumable ||
        !['attached', 'detached'].includes(record.phase) ||
        record.retirement ||
        !record.room ||
        this.#tokens.get(record.tokenDigest) !== record ||
        (record.phase === 'attached' ? !record.owner || record.expiresAt !== Infinity : record.owner !== null)
      )
        throw failure('SESSION_UNSAVABLE');
      entries.push({
        connection: record.connection,
        namespace: record.namespace,
        playerId: record.playerId,
        tokenDigest: record.tokenDigest,
        expiresAt: this.#persistentNames
          ? PERSISTENT_SESSION_EXPIRY
          : record.phase === 'attached'
            ? capturedAt + this.#grace
            : record.expiresAt,
        resumeTokens: record.resumeTokens,
        resumeAt: record.resumeAt,
      });
    }
    return sessionEntries(entries, this.#max);
  }

  /**
   * Trusted joint-restore port, never wire authentication. bindings is a Map from connection to
   * { room, playerId, lastSeq, ackSeq } from the same restored world and first-result ledger.
   * acquire(namespace) must obtain a new real room reservation for each record. All records,
   * INCLUDING already expired records, are returned; before admission/ticks the caller retires
   * expired bodies and ledgers through retire(). No deadline or rate bucket is renewed here.
   */
  async importSessions(entries, { bindings, acquire } = {}) {
    if (this.#closed) throw failure('SERVER_CLOSED');
    if (this.#importing) throw failure('SESSION_IMPORT_IN_PROGRESS');
    if (this.#records.size || this.#tokens.size || this.#names.size) throw failure('SESSION_NOT_EMPTY');
    const copies = sessionEntries(entries, this.#max);
    if (!(bindings instanceof Map) || bindings.size !== copies.length || typeof acquire !== 'function')
      throw failure('INVALID_SESSION_BINDINGS');
    const expected = [],
      rooms = new Map();
    for (const entry of copies) {
      const binding = bindings.get(entry.connection);
      if (
        !binding ||
        !binding.room ||
        typeof binding.room !== 'object' ||
        typeof binding.room.sessionState !== 'function' ||
        binding.playerId !== entry.playerId ||
        !counter(binding.lastSeq) ||
        !counter(binding.ackSeq) ||
        binding.ackSeq > binding.lastSeq ||
        (rooms.has(entry.namespace) && rooms.get(entry.namespace) !== binding.room)
      )
        throw failure('INVALID_SESSION_BINDINGS');
      rooms.set(entry.namespace, binding.room);
      expected.push({ room: binding.room, lastSeq: binding.lastSeq, ackSeq: binding.ackSeq });
    }
    this.#importing = true;
    const handles = new Set(),
      records = [];
    let committed = false;
    try {
      for (const entry of copies) {
        const handle = acquire(entry.namespace);
        if (
          !handle ||
          typeof handle !== 'object' ||
          typeof handle.release !== 'function' ||
          handles.has(handle)
        )
          throw failure('INVALID_SESSION_RESERVATION');
        handles.add(handle);
        if (
          handle.name !== entry.namespace ||
          !Number.isSafeInteger(handle.generation) ||
          handle.generation < 1 ||
          !handle.ready ||
          typeof handle.ready.then !== 'function'
        )
          throw failure('INVALID_SESSION_RESERVATION');
        const record = {
          ...entry,
          name: entry.playerId,
          expiresAt: this.#persistentNames ? Infinity : entry.expiresAt,
          handle,
          owner: null,
          token: null,
          resumable: true,
          phase: 'detached',
          chain: Promise.resolve(),
          room: null,
          retirement: null,
        };
        this.#expiryOrder.set(record, this.#nextOrder++);
        records.push(record);
      }
      for (let index = 0; index < records.length; index++) {
        const record = records[index],
          binding = expected[index];
        const room = await record.handle.ready;
        if (room !== binding.room) throw failure('SESSION_BASELINE_MISMATCH');
        const state = await room.sessionState(record.connection);
        if (
          !state ||
          state.playerId !== record.playerId ||
          state.lastSeq !== binding.lastSeq ||
          state.ackSeq !== binding.ackSeq
        )
          throw failure('SESSION_BASELINE_MISMATCH');
        record.room = room;
      }
      if (this.#closed) throw failure('SERVER_CLOSED');
      if (this.#records.size || this.#tokens.size) throw failure('SESSION_NOT_EMPTY');
      const nextRecords = new Map(records.map((record) => [record.connection, record]));
      const nextTokens = new Map(records.map((record) => [record.tokenDigest, record]));
      const nextNames = this.#persistentNames
        ? new Map(records.map((record) => [this.#nameKey(record.namespace, record.name), record]))
        : new Map();
      const nextExpiry = new SessionExpiryIndex();
      if (!this.#persistentNames)
        for (const record of records) nextExpiry.add(record, record.expiresAt, this.#expiryOrder.get(record));
      this.#records = nextRecords;
      this.#tokens = nextTokens;
      this.#names = nextNames;
      this.#expiry = nextExpiry;
      this.#retiringCount = 0;
      this.#detachedCount = records.length;
      committed = true;
      return Object.freeze(records);
    } finally {
      if (!committed)
        for (const handle of handles) {
          try {
            handle.release();
          } catch (error) {
            this.#report(error);
          }
        }
      this.#importing = false;
    }
  }

  /** Wait for attached, detached and retiring chains until membership/promises are stable; never sweep. */
  async drainSessions(namespace = null) {
    namespaceFilter(namespace);
    if (this.#importing) throw failure('SESSION_IMPORT_IN_PROGRESS');
    for (;;) {
      const selected = [...this.#records.values()].filter(
        (record) => namespace === null || record.namespace === namespace,
      );
      const snapshot = selected.map((record) => ({
        record,
        chain: record.chain,
        retirement: record.retirement,
      }));
      const outcomes = await Promise.all(
        snapshot.map(({ chain, retirement }) => Promise.allSettled([chain, retirement])),
      );
      if (outcomes.some((results) => results.some((result) => result.status === 'rejected')))
        throw failure('SESSION_DRAIN_FAILED');
      const current = [...this.#records.values()].filter(
        (record) => namespace === null || record.namespace === namespace,
      );
      if (
        current.length === snapshot.length &&
        current.every(
          (record, index) =>
            record === snapshot[index].record &&
            record.chain === snapshot[index].chain &&
            record.retirement === snapshot[index].retirement,
        )
      )
        return current.length;
    }
  }

  stats() {
    const expiryIndex = this.#expiry.stats();
    const total = this.#records.size;
    const detached = this.#detachedCount;
    const retiring = this.#retiringCount;
    return Object.freeze({
      total,
      attached: total - detached - retiring,
      detached,
      retiring,
      maximum: this.#max,
      graceMs: this.#grace,
      ...(this.#persistentNames ? { identityMode: 'name' } : {}),
      expiryIndex,
    });
  }

  close() {
    this.#closed = true;
    this.#expiry.clear();
    return Promise.allSettled(
      [...this.#records.values()].map((record) => this.retire(record, 'SERVER_CLOSED')),
    );
  }
}
