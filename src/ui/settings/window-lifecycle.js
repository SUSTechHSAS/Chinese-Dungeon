const windows = new WeakMap();

export function beginSettingsWindowView(overlay) {
  const previous = windows.get(overlay),
    record = { cleanup: null };
  windows.set(overlay, record);
  previous?.cleanup?.();
  return record;
}
export function isSettingsWindowViewCurrent(overlay, record) {
  return windows.get(overlay) === record;
}
export function registerSettingsWindowCleanup(overlay, record, cleanup) {
  if (isSettingsWindowViewCurrent(overlay, record)) record.cleanup = cleanup;
  else cleanup();
}
export function retireSettingsWindowView(overlay) {
  const previous = windows.get(overlay),
    record = { cleanup: null, closed: true };
  windows.set(overlay, record);
  previous?.cleanup?.();
  return record;
}
