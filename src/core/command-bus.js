/**
 * Application commands are transport-independent and keep sync/async return values.
 *
 * Envelope (all optional, for a future authority/relay): metadata.actorId names the issuing actor,
 * metadata.idempotencyKey makes a retried command return its first result without running again,
 * and metadata.expectedRevision rejects a command issued against an older world revision. Every
 * successful command advances `revision`.
 */
export class CommandBus {
  #handlers = new Map();
  #sequence = 0;
  #revision = 0;
  #completed = new Map();
  #maxRemembered;

  constructor(events, { now = () => Date.now(), maxRemembered = 1000 } = {}) {
    this.events = events;
    this.now = now;
    this.#maxRemembered = maxRemembered;
  }

  get revision() {
    return this.#revision;
  }

  register(type, handler) {
    if (this.#handlers.has(type)) throw new Error(`Command already registered: ${type}`);
    if (typeof handler !== 'function') throw new TypeError(`Invalid command handler: ${type}`);
    this.#handlers.set(type, handler);
    return () => this.#handlers.delete(type);
  }

  has(type) {
    return this.#handlers.has(type);
  }

  execute(type, payload = {}, metadata = {}) {
    const handler = this.#handlers.get(type);
    if (!handler) throw new Error(`Unknown command: ${type}`);
    const key = metadata.idempotencyKey;
    if (key != null && this.#completed.has(key)) {
      const first = this.#completed.get(key);
      this.events.emit('command:duplicate', { type, metadata, first: first.command });
      return first.result;
    }
    if (metadata.expectedRevision != null && metadata.expectedRevision !== this.#revision) {
      const error = new Error(
        `Stale command ${type}: expected revision ${metadata.expectedRevision}, world is at ${this.#revision}`,
      );
      error.code = 'STALE_REVISION';
      this.events.emit('command:error', { command: { type, payload, metadata }, error });
      throw error;
    }
    const command = Object.freeze({
      type,
      payload,
      metadata,
      sequence: ++this.#sequence,
      revision: this.#revision,
      at: this.now(),
    });
    this.events.emit('command:before', command);
    const complete = (result) => {
      this.#revision++;
      if (key != null) this.#remember(key, { command, result });
      this.events.emit('command:after', { command, result });
      return result;
    };
    const failed = (error) => {
      this.events.emit('command:error', { command, error });
      throw error;
    };
    try {
      const result = handler(payload, command);
      return result && typeof result.then === 'function' ? result.then(complete, failed) : complete(result);
    } catch (error) {
      return failed(error);
    }
  }

  #remember(key, entry) {
    this.#completed.set(key, entry);
    while (this.#completed.size > this.#maxRemembered)
      this.#completed.delete(this.#completed.keys().next().value);
  }

  clear() {
    this.#handlers.clear();
    this.#completed.clear();
  }
}
