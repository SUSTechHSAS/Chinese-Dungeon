const registriesByRuntime = new WeakMap();

export class EntityContentRegistry {
  constructor(runtime) {
    this.runtime = runtime;
  }

  get state() {
    return this.runtime.state;
  }

  get rules() {
    return this.runtime.rules;
  }

  get data() {
    return this.runtime.data;
  }

  get types() {
    return this.runtime.types;
  }

  get platform() {
    return this.runtime.platform;
  }
}

export function getEntityContentRegistry(runtime) {
  if (runtime == null) throw new TypeError('Entity content requires an explicit runtime');
  let registry = registriesByRuntime.get(runtime);
  if (!registry) {
    registry = new EntityContentRegistry(runtime);
    registriesByRuntime.set(runtime, registry);
  }
  return registry;
}

export function entityContent(runtime) {
  return getEntityContentRegistry(runtime);
}

export function getEntityType(runtime, name) {
  return entityContent(runtime).types[name];
}

export function getEntityIcon(runtime, name) {
  return entityContent(runtime).state.render.图标映射[name];
}

export function callEntityRandom(runtime) {
  return entityContent(runtime).state.game.prng.call(void 0);
}
