/** Explicitly negotiated room-challenge metadata; ordinary native waves are not floor changes. */
export const CHALLENGE_STATE_CAPABILITY = 'challenge-state-v1';

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const scalar = (value) =>
  value === null || typeof value === 'boolean' || Number.isFinite(value) || text(value);
const maxCells = 512 * 512;
const stateFields = new Set([
  '进行中',
  '已完成',
  '当前波次',
  '总波次',
  '波次最大回合数',
  '波次当前回合数',
  '挑战怪物层级',
  '候选怪物池',
  '波次内怪物',
  '原始门数据',
]);
const doorFields = new Set([
  'x',
  'y',
  '原类型',
  '原标识',
  '原颜色索引',
  '原钥匙ID',
  '原单向',
  '原单向方向',
  '原挑战单向门',
]);

function challengeState(value) {
  if (
    !object(value) ||
    Object.keys(value).some((key) => !stateFields.has(key)) ||
    typeof value.进行中 !== 'boolean' ||
    typeof value.已完成 !== 'boolean' ||
    (value.进行中 && value.已完成) ||
    !counter(value.当前波次) ||
    !counter(value.总波次) ||
    value.当前波次 > value.总波次 + 1 ||
    !counter(value.波次最大回合数) ||
    !Number.isSafeInteger(value.波次当前回合数) ||
    (value.挑战怪物层级 !== undefined && !Number.isSafeInteger(value.挑战怪物层级)) ||
    (value.候选怪物池 !== undefined &&
      (!Array.isArray(value.候选怪物池) ||
        value.候选怪物池.length > 1024 ||
        !value.候选怪物池.every(text))) ||
    !Array.isArray(value.波次内怪物) ||
    value.波次内怪物.length > maxCells ||
    !value.波次内怪物.every(
      (reference) =>
        typeof reference === 'string' &&
        /^怪物_(0|[1-9]\d*)$/.test(reference) &&
        counter(Number(reference.slice(3))),
    ) ||
    !Array.isArray(value.原始门数据) ||
    value.原始门数据.length > maxCells
  )
    return false;
  const doors = new Set();
  return value.原始门数据.every((door) => {
    if (
      !object(door) ||
      Object.keys(door).some((key) => !doorFields.has(key)) ||
      !counter(door.x) ||
      !counter(door.y) ||
      door.x >= 512 ||
      door.y >= 512 ||
      !(Number.isSafeInteger(door.原类型) || text(door.原类型)) ||
      !(
        door.原标识 === null ||
        (text(door.原标识) && door.原标识.startsWith('Symbol(') && door.原标识.endsWith(')'))
      ) ||
      (door.原颜色索引 !== undefined && door.原颜色索引 !== null && !counter(door.原颜色索引)) ||
      (door.原钥匙ID !== undefined && !scalar(door.原钥匙ID)) ||
      (door.原单向 !== undefined && typeof door.原单向 !== 'boolean') ||
      (door.原单向方向 !== undefined &&
        door.原单向方向 !== null &&
        !['N', 'E', 'S', 'W'].includes(door.原单向方向)) ||
      (door.原挑战单向门 !== undefined && typeof door.原挑战单向门 !== 'boolean')
    )
      return false;
    const key = `${door.x},${door.y}`;
    if (doors.has(key)) return false;
    doors.add(key);
    return true;
  });
}

/** Data-only schema. Native type, current index and actual footprint checks still own hydration. */
export function isNetworkChallengeStateList(value) {
  if (!Array.isArray(value) || value.length > maxCells) return false;
  const rooms = new Set(),
    monsters = new Set();
  return value.every((entry) => {
    if (
      !object(entry) ||
      Object.keys(entry).some((key) => !['id', '状态'].includes(key)) ||
      !counter(entry.id) ||
      rooms.has(entry.id) ||
      !challengeState(entry.状态)
    )
      return false;
    rooms.add(entry.id);
    for (const reference of entry.状态.波次内怪物) {
      if (monsters.has(reference)) return false;
      monsters.add(reference);
    }
    return true;
  });
}

/** A delta may hydrate only existing challenge rooms, never create/retype/resize a room. */
export function matchesNetworkChallengeRooms(value, rooms, size) {
  if (
    !isNetworkChallengeStateList(value) ||
    !Array.isArray(rooms) ||
    !counter(size) ||
    size === 0 ||
    size > 512
  )
    return false;
  const ids = new Set();
  for (const room of rooms) {
    if (
      !object(room) ||
      !counter(room.id) ||
      ids.has(room.id) ||
      !counter(room.x) ||
      !counter(room.y) ||
      !counter(room.w) ||
      !counter(room.h) ||
      room.w === 0 ||
      room.h === 0 ||
      room.x + room.w > size ||
      room.y + room.h > size
    )
      return false;
    ids.add(room.id);
  }
  const challenges = rooms.filter((room) => room.类型 === '挑战房间');
  return (
    value.length === challenges.length &&
    value.every(
      (entry, index) =>
        entry.id === challenges[index].id &&
        entry.状态.原始门数据.every((door) => door.x < size && door.y < size),
    )
  );
}

/** All other floor metadata is compared separately by the host's original static boundary. */
export function canDeltaNetworkChallengeState(before, after, size) {
  return (
    matchesNetworkChallengeRooms(before.挑战状态列表, before.房间列表, size) &&
    matchesNetworkChallengeRooms(after.挑战状态列表, after.房间列表, size) &&
    before.挑战状态列表.length === after.挑战状态列表.length &&
    before.挑战状态列表.every((entry, index) => entry.id === after.挑战状态列表[index].id) &&
    before.房间列表.length === after.房间列表.length &&
    before.房间列表.every((room, index) => {
      const next = after.房间列表[index];
      return ['id', 'x', 'y', 'w', 'h', '类型'].every((key) => room[key] === next[key]);
    })
  );
}
