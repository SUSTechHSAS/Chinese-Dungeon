/** Stable Chinese class IDs are part of the v1 save and editor-script formats. */
export class TypeRegistry {
  #types = new Map();

  constructor(fallback = () => undefined) {
    this.fallback = fallback;
    this.constructors = new Proxy(Object.create(null), {
      get: (_target, name) => this.resolve(name),
    });
  }

  register(name, constructor, { replace = false } = {}) {
    if (typeof constructor !== 'function') throw new TypeError(`Invalid entity constructor: ${name}`);
    if (this.#types.has(name) && this.#types.get(name) !== constructor && !replace) {
      throw new Error(`Entity type already registered: ${name}`);
    }
    this.#types.set(name, constructor);
    return constructor;
  }

  resolve(name) {
    return this.#types.get(name) ?? this.fallback(name);
  }
  require(name) {
    const constructor = this.resolve(name);
    if (!constructor) throw new Error(`Unknown entity type: ${name}`);
    return constructor;
  }
  create(name, configuration = {}) {
    return new (this.require(name))(configuration);
  }
  entries() {
    return [...this.#types.entries()];
  }
  clear() {
    this.#types.clear();
  }
}
