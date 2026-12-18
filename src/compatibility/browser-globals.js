/**
 * Only this boundary exports legacy names. Existing inline HTML handlers, v1
 * custom scripts, console commands, and third-party levels keep working.
 * Internal modules never use these globals to communicate with each other.
 */
export function installBrowserGlobals(runtime, host = runtime.platform.window) {
  const previous = new Map();
  // Validate the whole boundary before exposing anything. A collision must not
  // leave a partially installed runtime attached to the host window.
  for (const { name } of runtime.describeBindings()) {
    const descriptor = Object.getOwnPropertyDescriptor(host, name);
    if (descriptor && !descriptor.configurable) throw new Error(`Cannot expose legacy name: ${name}`);
    previous.set(name, descriptor);
  }
  for (const name of previous.keys()) {
    Object.defineProperty(host, name, {
      configurable: true,
      enumerable: true,
      get: () => runtime.read(name),
      set: (value) => runtime.write(name, value),
    });
  }
  return runtime.onDispose(() => {
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(host, name, descriptor);
      else delete host[name];
    }
  });
}
