/** Shared extension pipeline for generation, the editor, and the bestiary. */
export class ContentCatalog {
  #entries = new Map();

  register(kind, category, id, createEntry) {
    if (!['items', 'monsters'].includes(kind)) throw new Error(`Unknown content kind: ${kind}`);
    if (!category || !id || typeof createEntry !== 'function')
      throw new TypeError('A category, stable ID, and entry factory are required');
    const key = `${kind}:${id}`;
    if (this.#entries.has(key)) throw new Error(`Content already registered: ${key}`);
    this.#entries.set(key, { kind, category, createEntry });
    return () => this.#entries.delete(key);
  }

  decorate(kind, factory) {
    const catalog = this;
    const decorated = function (...args) {
      const pool = Reflect.apply(factory, this, args);
      for (const extension of catalog.#entries.values()) {
        if (extension.kind !== kind) continue;
        const entry = extension.createEntry();
        if (!entry || typeof entry.类 !== 'function')
          throw new TypeError('A content entry requires a constructor in 类');
        (pool[extension.category] ??= []).push(entry);
      }
      return pool;
    };
    Object.defineProperty(decorated, 'name', { value: factory.name });
    return decorated;
  }

  clear() {
    this.#entries.clear();
  }
}
