const isType = (value, Type) =>
  Boolean(value && typeof Type === 'function' && Object.getPrototypeOf(value) === Type.prototype);
const point = (entity, dungeon) =>
  Number.isSafeInteger(entity?.x) &&
  Number.isSafeInteger(entity?.y) &&
  entity.x >= 0 &&
  entity.y >= 0 &&
  Boolean(dungeon[entity.y]?.[entity.x]);

/** A wave contains native roots, never a failed nominee or an independently claimed body part. */
export function isPlacedChallengeMonster(world, monster, types = {}, Constructor = null) {
  const dungeon = world.地牢,
    listed = world.所有怪物;
  if (
    !Array.isArray(listed) ||
    !listed.includes(monster) ||
    !(monster?.当前生命值 > 0) ||
    !point(monster, dungeon) ||
    dungeon[monster.y][monster.x].关联怪物 !== monster ||
    (Constructor && !isType(monster, Constructor)) ||
    isType(monster, types.巨人部位) ||
    isType(monster, types.蜈蚣部位)
  )
    return false;

  let parts = [],
    centipede = false;
  if (isType(monster, types.巨人怪物)) {
    parts = monster.部位列表;
    if (!Array.isArray(parts) || parts.length !== 3 || monster.部位偏移?.length !== 3) return false;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i],
        offset = monster.部位偏移[i];
      if (
        !isType(part, types.巨人部位) ||
        part.主体 !== monster ||
        part.x !== monster.x + offset?.dx ||
        part.y !== monster.y + offset?.dy
      )
        return false;
    }
  } else if (isType(monster, types.蜈蚣怪物)) {
    centipede = true;
    parts = monster.身体部位;
    if (!Array.isArray(parts) || monster.长度 !== parts.length + 1) return false;
    let previous = monster;
    for (const part of parts) {
      if (
        !isType(part, types.蜈蚣部位) ||
        part.主体 !== monster ||
        part.跟随 !== previous ||
        !listed.includes(part)
      )
        return false;
      previous = part;
    }
  }
  const cells = new Set(),
    identities = new Set();
  for (const entity of [monster, ...parts]) {
    if (!point(entity, dungeon) || dungeon[entity.y][entity.x].关联怪物 !== entity) return false;
    const cell = entity.y + ',' + entity.x;
    if (cells.has(cell)) return false;
    cells.add(cell);
    if (centipede) {
      if (typeof entity.存档ID !== 'string' || !entity.存档ID || identities.has(entity.存档ID)) return false;
      identities.add(entity.存档ID);
    }
  }
  return true;
}

function captureFloor(ports) {
  const world = ports.world,
    dungeon = world.地牢,
    rooms = world.房间列表,
    floor = world.当前层数,
    types = ports.types,
    epoch = ports.getFloorEpoch?.();
  return {
    world,
    dungeon,
    rooms,
    types,
    current: () =>
      ports.world === world &&
      world.地牢 === dungeon &&
      world.房间列表 === rooms &&
      world.当前层数 === floor &&
      ports.types === types &&
      ports.getFloorEpoch?.() === epoch &&
      (!ports.current || ports.current()),
  };
}

function sameWave(frame, room, state, wave, active) {
  return (
    frame.current() &&
    frame.rooms?.includes(room) &&
    room.类型 === '挑战房间' &&
    room.挑战状态 === state &&
    state.波次内怪物 === wave &&
    state.进行中 === active
  );
}

/** Each nominee's receipt belongs to the exact room/state/array that preceded its callbacks. */
export function captureRoomChallengePlacement(ports, room) {
  const frame = captureFloor(ports),
    state = room.挑战状态,
    wave = state?.波次内怪物,
    active = state?.进行中;
  let committed = false;
  const current = () => !committed && Array.isArray(wave) && sameWave(frame, room, state, wave, active);
  return {
    current,
    commit(monster, Constructor, x, y, placed) {
      if (
        placed !== true ||
        !current() ||
        monster.x !== x ||
        monster.y !== y ||
        !isPlacedChallengeMonster(frame.world, monster, frame.types, Constructor) ||
        !current()
      )
        return false;
      if (!wave.includes(monster)) wave.push(monster);
      committed = true;
      return true;
    },
  };
}

/** Promotion follows an explicit wave source, not the destination's room ID or nearby monsters. */
export function captureRoomChallengeSuccession(ports, source, firstPart) {
  const rooms = ports.world.房间列表;
  if (!Array.isArray(rooms)) return null;
  const owners = rooms.filter(
    (room) =>
      room?.类型 === '挑战房间' &&
      room.挑战状态?.进行中 === true &&
      Array.isArray(room.挑战状态.波次内怪物) &&
      room.挑战状态.波次内怪物.includes(source),
  );
  if (owners.length !== 1) return null;
  const frame = captureFloor(ports),
    room = owners[0],
    state = room.挑战状态,
    wave = state.波次内怪物,
    x = firstPart?.x,
    y = firstPart?.y,
    id = firstPart?.存档ID;
  if (
    !isType(source, frame.types?.蜈蚣怪物) ||
    !isType(firstPart, frame.types?.蜈蚣部位) ||
    firstPart.主体 !== source ||
    !point(firstPart, frame.dungeon) ||
    frame.dungeon[y][x].关联怪物 !== firstPart ||
    typeof id !== 'string' ||
    !id ||
    !sameWave(frame, room, state, wave, true)
  )
    return null;
  let consumed = false;
  return (head) => {
    if (consumed) return false;
    consumed = true;
    if (
      !sameWave(frame, room, state, wave, true) ||
      !wave.includes(source) ||
      head.x !== x ||
      head.y !== y ||
      head.存档ID !== id ||
      !isPlacedChallengeMonster(frame.world, head, frame.types, frame.types.蜈蚣怪物) ||
      !sameWave(frame, room, state, wave, true)
    )
      return false;
    if (!wave.includes(head)) wave.push(head);
    return true;
  };
}
