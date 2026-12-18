export function getRuntimeDateConstructor(runtime) {
  return runtime.platform?.window?.Date ?? runtime.platform?.globals?.Date ?? Date;
}

export function runtimeDateNow(runtime) {
  const platformNow = runtime.platform?.now;
  if (typeof platformNow === 'function') {
    return Reflect.apply(platformNow, runtime.platform, []);
  }
  const DateConstructor = getRuntimeDateConstructor(runtime);
  return Reflect.apply(DateConstructor.now, DateConstructor, []);
}

export function createRuntimeDateNowReader(runtime) {
  return () => runtimeDateNow(runtime);
}

export function createRuntimeDate(runtime) {
  const DateConstructor = getRuntimeDateConstructor(runtime);
  return new DateConstructor();
}
