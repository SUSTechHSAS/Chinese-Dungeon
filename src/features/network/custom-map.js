const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const counter = (value) => Number.isSafeInteger(value) && value >= 0;

/** Public provenance only. An administrator's path and original JSON never cross the wire. */
export function isCustomMapSummary(value) {
  return (
    object(value) &&
    Object.keys(value).length === 7 &&
    ['version', 'title', 'sourceKind', 'sha256', 'startFloor', 'spawn', 'floors'].every((key) =>
      Object.hasOwn(value, key),
    ) &&
    value.version === 1 &&
    typeof value.title === 'string' &&
    value.title.trim().length > 0 &&
    value.title.length <= 128 &&
    !/[\x00-\x1f\x7f]/.test(value.title) &&
    ['editor', 'published'].includes(value.sourceKind) &&
    typeof value.sha256 === 'string' &&
    /^[0-9a-f]{64}$/.test(value.sha256) &&
    counter(value.startFloor) &&
    counter(value.floors) &&
    value.floors > 0 &&
    value.floors <= 32 &&
    object(value.spawn) &&
    Object.keys(value.spawn).length === 2 &&
    counter(value.spawn.x) &&
    value.spawn.x < 512 &&
    counter(value.spawn.y) &&
    value.spawn.y < 512
  );
}

/** Authored starting buffs are data, not the editor's inventory or deployed pets. */
export function isCustomMapPlayerDefaults(value) {
  return (
    object(value) &&
    Object.keys(value).length === 2 &&
    counter(value.equipmentCapacity) &&
    value.equipmentCapacity <= 9999 &&
    object(value.permanentBuffs) &&
    Array.isArray(value.permanentBuffs.已获得效果) &&
    value.permanentBuffs.已获得效果.every((entry) => typeof entry === 'string')
  );
}
