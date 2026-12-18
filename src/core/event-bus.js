/** Instance-owned events. Observers cannot interrupt a gameplay operation. */
export class EventBus {
  #listeners = new Map();
  #onError;

  constructor(onError = (error) => console.error(error)) {
    this.#onError = onError;
  }

  on(type, listener) {
    if (typeof listener !== 'function') throw new TypeError('Event listener must be a function');
    const listeners = this.#listeners.get(type) ?? new Set();
    listeners.add(listener);
    this.#listeners.set(type, listeners);
    return () => {
      listeners.delete(listener);
      if (!listeners.size) this.#listeners.delete(type);
    };
  }

  once(type, listener) {
    const unsubscribe = this.on(type, (value) => {
      unsubscribe();
      listener(value);
    });
    return unsubscribe;
  }

  emit(type, value) {
    for (const listener of [...(this.#listeners.get(type) ?? [])]) {
      try {
        listener(value);
      } catch (error) {
        this.#onError(error);
      }
    }
  }

  clear() {
    this.#listeners.clear();
  }
}
