const epochs = new WeakMap();
const observers = new WeakMap();

/** Private native managers retire their captured generations before a floor can return. */
export function onWorldFloorEpochChange(runtime, callback) {
  if (typeof callback !== 'function') throw new TypeError('Floor lifetime observer must be a function');
  let entries = observers.get(runtime);
  if (!entries) observers.set(runtime, (entries = new Set()));
  entries.add(callback);
  return () => entries.delete(callback);
}

/** Legacy runtimes retain a null epoch until an authority explicitly rotates it. */
export function getWorldFloorEpoch(runtime) {
  return epochs.get(runtime) ?? null;
}

/** Retire captured floor scopes without cancelling their native cleanup callbacks. */
export function advanceWorldFloorEpoch(runtime) {
  const epoch = Symbol('world-floor');
  epochs.set(runtime, epoch);
  for (const callback of [...(observers.get(runtime) ?? [])]) callback(epoch);
  return epoch;
}
