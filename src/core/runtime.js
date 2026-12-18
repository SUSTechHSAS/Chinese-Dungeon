import { EventBus } from './event-bus.js';
import { CommandBus } from './command-bus.js';
import { TypeRegistry } from './type-registry.js';

/**
 * A runtime owns every mutable binding. Feature modules receive it explicitly;
 * neither this kernel nor its services import DOM, Socket.IO, or game content.
 */
export class GameRuntime {
  #bindings = new Map();
  #initializers = new Map();
  #disposers = [];
  #decorators = new Map();
  #initialized = false;
  #disposed = false;

  constructor({ platform, bindings = [] } = {}) {
    this.platform = platform;
    this.events = new EventBus((error) => platform?.console?.error(error));
    this.commands = new CommandBus(this.events, { now: () => platform?.now?.() ?? Date.now() });
    this.registry = new TypeRegistry((name) => platform?.window?.[name]);
    this.state = Object.create(null);
    this.data = Object.create(null);
    this.view = Object.create(null);
    this.rules = Object.create(null);
    this.types = Object.create(null);
    this.compat = { thisValue: (value) => (value == null ? platform?.window : Object(value)) };
    for (const binding of bindings) this.declare(binding);
  }

  declare({ name, path, kind = 'let' }) {
    if (this.#bindings.has(name)) throw new Error(`Duplicate binding: ${name}`);
    let owner = this;
    for (const segment of path.slice(0, -1)) owner = owner[segment] ??= Object.create(null);
    const key = path.at(-1);
    const binding = { name, path, kind, owner, key, initialized: false };
    Object.defineProperty(owner, key, {
      configurable: true,
      enumerable: true,
      get() {
        throw new ReferenceError(`Cannot access '${name}' before initialization`);
      },
      set() {
        throw new ReferenceError(`Cannot access '${name}' before initialization`);
      },
    });
    this.#bindings.set(name, binding);
    if (kind === 'var') this.initialize(name, undefined);
  }

  initialize(name, value) {
    const binding = this.#bindings.get(name);
    if (!binding) throw new Error(`Undeclared binding: ${name}`);
    if (binding.initialized && binding.kind !== 'var') throw new Error(`Binding initialized twice: ${name}`);
    for (const decorate of this.#decorators.get(name) ?? []) value = decorate(value);
    Object.defineProperty(binding.owner, binding.key, {
      value,
      writable: binding.kind !== 'const',
      enumerable: true,
      configurable: true,
    });
    binding.initialized = true;
    if (binding.kind === 'class') this.registry.register(name, value);
    return value;
  }

  defineFunction(name, value) {
    return this.initialize(name, value);
  }
  decorateBinding(name, decorate) {
    const binding = this.#bindings.get(name);
    if (!binding || binding.initialized)
      throw new Error(`Binding must be declared but not initialized: ${name}`);
    if (typeof decorate !== 'function') throw new TypeError('A binding decorator must be a function');
    const decorators = this.#decorators.get(name) ?? [];
    decorators.push(decorate);
    this.#decorators.set(name, decorators);
  }
  read(name) {
    const binding = this.#bindings.get(name);
    if (!binding) throw new ReferenceError(`Unknown binding: ${name}`);
    return binding.owner[binding.key];
  }
  write(name, value) {
    const binding = this.#bindings.get(name);
    if (!binding) throw new ReferenceError(`Unknown binding: ${name}`);
    binding.owner[binding.key] = value;
    if (binding.kind === 'class') this.registry.register(name, value, { replace: true });
    return value;
  }
  has(name) {
    return this.#bindings.has(name);
  }
  describeBindings() {
    return [...this.#bindings.values()].map(({ name, path, kind, initialized }) => ({
      name,
      path,
      kind,
      initialized,
    }));
  }

  /** Original top-level execution order is explicit; function hoisting is preserved. */
  addInitializer(order, initialize) {
    if (this.#initialized) throw new Error('Runtime is already initialized');
    if (this.#initializers.has(order)) throw new Error(`Duplicate initialization order: ${order}`);
    this.#initializers.set(order, initialize);
  }
  initializeAll({ shouldInitialize = () => true } = {}) {
    if (this.#initialized) throw new Error('Runtime is already initialized');
    if (typeof shouldInitialize !== 'function')
      throw new TypeError('An initializer policy must be a function');
    for (const [order, initialize] of [...this.#initializers].sort(([a], [b]) => a - b)) {
      try {
        // A headless composition may omit explicitly identified presentation effects, never
        // whole content modules. State/type initializers still retain their original order.
        if (!shouldInitialize(order)) continue;
        initialize.call(this.platform?.window);
      } catch (error) {
        error.message = `[initialization ${order}] ${error.message}`;
        throw error;
      }
    }
    this.#initialized = true;
    this.#initializers.clear();
    this.#decorators.clear();
    this.events.emit('runtime:ready', this);
    return this;
  }
  onDispose(dispose) {
    this.#disposers.push(dispose);
    return dispose;
  }
  get disposed() {
    return this.#disposed;
  }
  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const dispose of this.#disposers.splice(0).reverse()) {
      try {
        dispose();
      } catch (error) {
        this.platform?.console?.error(error);
      }
    }
    this.events.emit('runtime:disposed', this);
    this.commands.clear();
    this.events.clear();
    this.registry.clear();
    this.#initializers.clear();
    this.#decorators.clear();
  }
}
