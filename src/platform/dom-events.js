/** Shared listener lifecycle; the target only needs the EventTarget interface. */
export class DomEvents {
  #listeners = new Set();
  #byTarget = new WeakMap();
  #sweep = null;

  #typesFor(target, listener, create = false) {
    let listeners = this.#byTarget.get(target);
    if (!listeners) {
      if (!create) return;
      this.#byTarget.set(target, (listeners = new WeakMap()));
    }
    let types = listeners.get(listener);
    if (!types && create) listeners.set(listener, (types = new Map()));
    return types;
  }

  // Effects create many short-lived nodes. Full-array pruning/dedup on every registration made
  // one burst quadratic. The weak index never retains targets/callbacks; a bounded sweep also
  // removes expired bookkeeping without a global timer or an unbounded scan per new effect.
  #prune() {
    this.#sweep ??= this.#listeners.values();
    for (let count = 0; count < 8; count++) {
      const next = this.#sweep.next();
      if (next.done) {
        this.#sweep = null;
        break;
      }
      const entry = next.value;
      if (!entry.target.deref() || !entry.listener.deref()) this.#listeners.delete(entry);
    }
  }

  on(target, type, listener, options) {
    target.addEventListener(type, listener, options);
    if (listener == null) return;
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    this.#prune();
    const types = this.#typesFor(target, listener, true);
    let pair = types.get(type);
    if (!pair) types.set(type, (pair = []));
    if (pair[Number(capture)]) return;
    const entry = { target: new WeakRef(target), type, listener: new WeakRef(listener), capture };
    pair[Number(capture)] = entry;
    this.#listeners.add(entry);
  }

  off(target, type, listener, options) {
    target.removeEventListener(type, listener, options);
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const types = this.#typesFor(target, listener);
    const pair = types?.get(type);
    if (!pair) return;
    const index = Number(capture);
    this.#listeners.delete(pair[index]);
    pair[index] = undefined;
    if (!pair[0] && !pair[1]) types.delete(type);
    if (types.size === 0) this.#byTarget.get(target).delete(listener);
  }

  bind(target, type, listener, options) {
    this.on(target, type, listener, options);
    return () => this.off(target, type, listener, options);
  }

  dispose() {
    const listeners = this.#listeners;
    this.#listeners = new Set();
    this.#byTarget = new WeakMap();
    this.#sweep = null;
    for (const entry of listeners) {
      const target = entry.target.deref(),
        listener = entry.listener.deref();
      if (target && listener) target.removeEventListener(entry.type, listener, entry.capture);
    }
  }
}
