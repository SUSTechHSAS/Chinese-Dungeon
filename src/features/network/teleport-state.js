/** Private saved destinations are data, never a client-authored movement capability. */
export const TELEPORT_POINTS_CAPABILITY = 'teleport-points-v1';
export const teleportPointLimits = Object.freeze({ maxPoints: 64, maxId: 256, maxName: 512, maxSize: 512 });

const fields = ['id', '名称', '层数', 'x', 'y'];
const text = (value, maximum) => typeof value === 'string' && value.length > 0 && value.length <= maximum;
const coordinate = (value) =>
  Number.isSafeInteger(value) && value >= 0 && value < teleportPointLimits.maxSize;

export function isTeleportPointAction(value) {
  if (!value || value.type !== 'teleportPoint') return false;
  if (
    Object.keys(value).some(
      (key) => !['type', 'protocol', 'seq', 'ackRev', 'command', 'id', 'name'].includes(key),
    )
  )
    return false;
  switch (value.command) {
    case 'open':
      return value.id === undefined && value.name === undefined;
    case 'save':
      return (
        value.id === undefined &&
        (value.name === undefined ||
          (typeof value.name === 'string' && value.name.length <= teleportPointLimits.maxName))
      );
    case 'delete':
    case 'execute':
      return value.name === undefined && text(value.id, teleportPointLimits.maxId);
    default:
      return false;
  }
}

export function isTeleportPointList(value) {
  if (
    !Array.isArray(value) ||
    value.length > teleportPointLimits.maxPoints ||
    Reflect.ownKeys(value).length !== value.length + 1
  )
    return false;
  const ids = new Set(),
    locations = new Set();
  for (let index = 0; index < value.length; index++) {
    const entry = Object.getOwnPropertyDescriptor(value, String(index));
    if (!entry?.enumerable || !Object.hasOwn(entry, 'value')) return false;
    const point = entry.value;
    if (
      !point ||
      typeof point !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(point)) ||
      Reflect.ownKeys(point).length !== fields.length
    )
      return false;
    const data = {};
    for (const field of fields) {
      const property = Object.getOwnPropertyDescriptor(point, field);
      if (!property?.enumerable || !Object.hasOwn(property, 'value')) return false;
      data[field] = property.value;
    }
    if (
      !text(data.id, teleportPointLimits.maxId) ||
      !text(data.名称, teleportPointLimits.maxName) ||
      !Number.isSafeInteger(data.层数) ||
      !coordinate(data.x) ||
      !coordinate(data.y) ||
      ids.has(data.id)
    )
      return false;
    const location = `${data.层数}:${data.x},${data.y}`;
    if (locations.has(location)) return false;
    ids.add(data.id);
    locations.add(location);
  }
  return true;
}

/** Copy only the five source-owned fields; no item/native references enter a wire or disk record. */
export function copyTeleportPoints(points) {
  if (!isTeleportPointList(points)) throw new TypeError('Invalid private teleport points');
  return points.map(({ id, 名称, 层数, x, y }) => ({ id, 名称, 层数, x, y }));
}

/** Completion is an authority receipt, not a MOVE or a client distance heuristic. */
export function isTeleportState(value) {
  if (value === null) return true;
  const fields = ['version', 'actorId', 'sequence', 'actionSeq', 'phase', 'pointId', 'floor', 'x', 'y'];
  if (
    !value ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
    Reflect.ownKeys(value).length !== fields.length
  )
    return false;
  const data = {};
  for (const field of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(value, field);
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) return false;
    data[field] = descriptor.value;
  }
  return (
    data.version === 1 &&
    text(data.actorId, 256) &&
    text(data.pointId, teleportPointLimits.maxId) &&
    Number.isSafeInteger(data.sequence) &&
    data.sequence > 0 &&
    Number.isSafeInteger(data.actionSeq) &&
    data.actionSeq >= 0 &&
    ['pending', 'completed', 'failed', 'cancelled'].includes(data.phase) &&
    Number.isSafeInteger(data.floor) &&
    coordinate(data.x) &&
    coordinate(data.y)
  );
}
