const preparing = new WeakSet();

export const isPreparingNetworkState = (runtime) => preparing.has(runtime);

/**
 * Native entity constructors close over this runtime. Run them synchronously against detached
 * domains, never the published graph. No await, DOM, transport or constructor timer is allowed.
 * WeakMap registrations of new entities are safe; strong registries must opt out during preparation.
 */
export function withNetworkConstructionState(runtime, state, construct) {
  if (preparing.has(runtime)) throw new Error('Nested network state construction');
  const previousState = runtime.state,
    previousPlatform = runtime.platform;
  const unavailable = () => {
    throw new Error('Presentation is unavailable while preparing network state');
  };
  const platform = Object.create(previousPlatform);
  Object.defineProperties(platform, {
    document: { value: new Proxy({}, { get: unavailable }) },
    globals: { value: new Proxy({}, { get: unavailable, set: unavailable }) },
    setTimeout: { value: () => null },
    setInterval: { value: unavailable },
    requestAnimationFrame: { value: unavailable },
    fetch: { value: unavailable },
    alert: { value: unavailable },
    confirm: { value: unavailable },
  });
  preparing.add(runtime);
  runtime.state = state;
  runtime.platform = platform;
  try {
    const result = construct();
    if (result?.then) throw new TypeError('Network state preparation must be synchronous');
    return result;
  } finally {
    runtime.platform = previousPlatform;
    runtime.state = previousState;
    preparing.delete(runtime);
  }
}
