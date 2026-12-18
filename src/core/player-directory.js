import { isActorContext } from './actor-identity.js';

/** Owned actor contexts only. Network rendering snapshots are not executable players. */
export class ActorDirectory {
  #players = new Map();
  #localId;
  #localIsObserver;
  #removalListeners = new Set();

  constructor(local, { localIsObserver = false } = {}) {
    if (typeof localIsObserver !== 'boolean') throw new TypeError('Local observer mode must be a boolean');
    this.#localIsObserver = localIsObserver;
    this.add(local);
    this.#localId = local.id;
  }

  get local() {
    return this.require(this.#localId);
  }

  get localIsObserver() {
    return this.#localIsObserver;
  }

  /** Every owned player body, in registration order. An observer local is not a body. */
  list() {
    const actors = [...this.#players.values()];
    return this.#localIsObserver ? actors.filter((actor) => actor.id !== this.#localId) : actors;
  }

  add(actor) {
    if (!actor || typeof actor.id !== 'string' || !actor.id.trim())
      throw new TypeError('Player context requires a stable string ID');
    if (this.#players.has(actor.id)) throw new Error(`Player already registered: ${actor.id}`);
    const identity = Object.getOwnPropertyDescriptor(actor, 'id');
    if (!identity || identity.writable !== false || identity.configurable !== false)
      throw new TypeError('Player context identity must be immutable');
    if (!isActorContext(actor)) throw new TypeError('Player context must be an owned actor context');
    this.#players.set(actor.id, actor);
    return actor;
  }

  has(id) {
    return this.#players.has(id);
  }

  require(id) {
    if (!this.#players.has(id)) throw new Error(`Unknown player: ${String(id)}`);
    return this.#players.get(id);
  }

  /** Observe actor removal for application-owned capability lifecycle cleanup. */
  onRemove(listener) {
    if (typeof listener !== 'function') throw new TypeError('Actor removal listener must be a function');
    this.#removalListeners.add(listener);
    return () => this.#removalListeners.delete(listener);
  }

  remove(id) {
    if (id === this.#localId) throw new Error('Cannot remove the local player');
    const actor = this.#players.get(id);
    if (!actor) return false;
    this.#players.delete(id);
    for (const listener of this.#removalListeners) listener(actor);
    return true;
  }

  clear() {
    const actors = this.list();
    if (this.#localIsObserver) {
      // Keep the runtime context and its reserved identity, even after all bodies leave.
      for (const actor of actors) this.#players.delete(actor.id);
    } else {
      this.#players.clear();
    }
    for (const actor of actors) for (const listener of this.#removalListeners) listener(actor);
  }
}

/** Backward-compatible name used by existing application and tests. */
export { ActorDirectory as PlayerDirectory };
