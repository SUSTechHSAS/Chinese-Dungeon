import { propertyRoomKinds } from './property-schema.js';

/** IDs use the legacy loose comparison, including numeric strings. Lookup stays live. */
function findRoom(ports, id) {
  return ports.world.房间列表[ports.world.房间列表.findIndex((item) => item?.id == id)];
}

export function setRoomLocked(room, locked, ports) {
  const index = ports.world.上锁房间列表.findIndex((entry) => entry.id === room.id);
  if (locked && index === -1) {
    room.颜色索引 = room.颜色索引 || 0;
    ports.world.上锁房间列表.push({ ...room, 颜色索引: room.颜色索引 });
  } else if (!locked && index !== -1) {
    ports.world.上锁房间列表.splice(index, 1);
    delete room.颜色索引;
  }
  room.门.forEach((position) => {
    const cell = ports.world.地牢[position.y]?.[position.x];
    if (cell) {
      cell.背景类型 = locked ? ports.data.单元格类型.上锁的门 : ports.data.单元格类型.门;
      if (locked) cell.颜色索引 = room.颜色索引 || 0;
      const door = ports.world.门实例列表.get(cell.标识);
      if (door) {
        door.类型 = locked ? '上锁的门' : '门';
        door.是否上锁 = locked;
      }
    }
  });
}

export function setRoomColor(room, color, ports) {
  room.颜色索引 = color;
  const index = ports.world.上锁房间列表.findIndex((entry) => entry.id === room.id);
  if (index !== -1) ports.world.上锁房间列表[index].颜色索引 = color;
  room.门.forEach((position) => {
    const cell = ports.world.地牢[position.y]?.[position.x];
    if (cell && cell.背景类型 === ports.data.单元格类型.上锁的门) cell.颜色索引 = color;
  });
}

export function linkDoorToRoom(door, value, ports) {
  const next = value === -1 || Number.isNaN(parseInt(value)) ? null : parseInt(value);
  const previous = door.房间ID;
  if (previous !== null && findRoom(ports, previous)) {
    findRoom(ports, previous).门 = findRoom(ports, previous).门.filter(
      (position) => !(position.x === door.所在位置.x && position.y === door.所在位置.y),
    );
  }
  door.房间ID = next;
  if (next !== null && findRoom(ports, next)) {
    if (
      !findRoom(ports, next).门.some(
        (position) => position.x === door.所在位置.x && position.y === door.所在位置.y,
      )
    )
      findRoom(ports, next).门.push({ ...door.所在位置 });
  }
  ports.world.房间列表.sort((a, b) => a.id - b.id);
}

/** Paired cells share door flags, but the paired door instance is deliberately not rewritten. */
export function setDoorProperty(target, key, value, ports) {
  const cell =
    target instanceof ports.types.门 ? ports.world.地牢[target.所在位置.y][target.所在位置.x] : target;
  const door = target instanceof ports.types.门 ? target : ports.world.门实例列表.get(target.标识);
  if (key === '是否上锁' && door) {
    door.是否上锁 = value;
    cell.背景类型 = value ? ports.data.单元格类型.上锁的门 : ports.data.单元格类型.门;
    door.类型 = value ? '上锁的门' : '门';
  } else cell[key] = value;
  const paired = cell.配对单元格位置;
  if (paired) {
    const other = ports.world.地牢[paired.y]?.[paired.x];
    if (other) {
      if (key === '是否上锁' && door)
        other.背景类型 = value ? ports.data.单元格类型.上锁的门 : ports.data.单元格类型.门;
      else other[key] = value;
    }
  }
}

export function changeRoomId(room, value, ports) {
  const next = parseInt(value),
    previous = room.id;
  if (next !== previous && !Number.isNaN(next) && !ports.world.房间列表.some((item) => item?.id == next)) {
    ports.world.房间列表.splice(ports.world.房间列表.indexOf(room), 1);
    ports.world.房间列表.push(room);
    // v1535 sorts before assigning the new ID; locked-room copies are not relinked here.
    ports.world.房间列表.sort((a, b) => a.id - b.id);
    room.id = next;
    for (let y = room.y; y < room.y + room.h; y++) {
      for (let x = room.x; x < room.x + room.w; x++) {
        if (ports.world.房间地图[y]?.[x] === previous) ports.world.房间地图[y][x] = next;
      }
    }
    room.门.forEach((position) => {
      const door = ports.world.门实例列表.get(ports.world.地牢[position.y][position.x].标识);
      if (door) door.房间ID = next;
    });
  } else if (next !== previous) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [`房间ID ${next} 已存在或无效！`, '错误']);
  }
}

export function changeRoomType(room, previous, next, { effects, actor }) {
  if (next === previous) return;
  Reflect.apply(effects.getClearRoom(actor), undefined, [room]);
  room.类型 = next;
  delete room.棋子数量;
  const selector = propertyRoomKinds.find((kind) => kind.name === next)?.generatorSelector;
  if (selector) Reflect.apply(effects[selector](actor), undefined, [room]);
}

/** The visitor supplies class names as they are read, after the old list has been reset. */
export function replaceRoomCandidates(room, visit) {
  room.挑战状态.候选怪物池 = [];
  visit((className) => room.挑战状态.候选怪物池.push(className));
}

export function containsSpawnPosition(room, actor) {
  return (
    actor.spawnPosition.x >= room.x &&
    actor.spawnPosition.x < room.x + room.w &&
    actor.spawnPosition.y >= room.y &&
    actor.spawnPosition.y < room.y + room.h
  );
}

export function setRoomExplored(room, containsSpawn, explored) {
  if (containsSpawn && !explored) {
    room.已探索 = true;
    return true;
  }
  room.已探索 = explored;
  return false;
}

export function replaceRoomRewards(room, readRewards) {
  if (typeof readRewards === 'function') {
    const rewards = Reflect.apply(readRewards, undefined, []);
    room.自定义奖励 = rewards;
  }
}
