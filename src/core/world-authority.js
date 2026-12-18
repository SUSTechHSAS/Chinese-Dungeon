import { CommandBus } from './command-bus.js';

/**
 * Transport-free world authority: the single place that applies commands, in arrival order.
 * Clients submit intents; the authority stamps each applied command with the world revision,
 * broadcasts it to every subscriber and keeps a bounded log so a reconnecting client can catch up
 * from the last revision it saw. A real server wraps this behind a socket; tests drive it directly.
 */
export class WorldAuthority {
  #bus;
  #events = { emit() {} };
  #log = [];
  #subscribers = new Map();
  #maxLog;

  constructor({ maxLog = 5000, now } = {}) {
    this.#bus = new CommandBus(this.#events, { now });
    this.#maxLog = maxLog;
  }

  get revision() {
    return this.#bus.revision;
  }

  register(type, handler) {
    return this.#bus.register(type, handler);
  }

  /** Subscribe a client; returns an unsubscribe function. */
  subscribe(clientId, listener) {
    this.#subscribers.set(clientId, listener);
    return () => this.#subscribers.delete(clientId);
  }

  /**
   * Apply one intent. Resolves to { ok, revision, result } or { ok: false, code, revision }.
   * A rejected or duplicate command is answered only to its sender, never broadcast.
   */
  submit(clientId, { type, payload = {}, actorId = clientId, idempotencyKey, expectedRevision }) {
    const before = this.#bus.revision;
    let result;
    try {
      result = this.#bus.execute(type, payload, { actorId, idempotencyKey, expectedRevision });
    } catch (error) {
      return { ok: false, code: error.code ?? 'REJECTED', message: error.message, revision: before };
    }
    if (this.#bus.revision === before) return { ok: true, duplicate: true, result, revision: before };
    const entry = Object.freeze({ revision: this.#bus.revision, type, payload, actorId, result });
    this.#log.push(entry);
    if (this.#log.length > this.#maxLog) this.#log.shift();
    for (const listener of this.#subscribers.values()) listener(entry);
    return { ok: true, result, revision: entry.revision };
  }

  /** Entries after `revision`, or null when the log no longer reaches back that far (full resync). */
  since(revision) {
    if (revision >= this.#bus.revision) return [];
    if (this.#log.length === 0 || this.#log[0].revision > revision + 1) return null;
    return this.#log.filter((entry) => entry.revision > revision);
  }
}
