const specialRespawnLevels = Object.freeze({ corridor: 5, corridorSize: 85, finalRoom: 15 });

function caveSpawn(actor, { effects }) {
  const revealed = Array.from(actor.revealedCells);
  if (revealed.length > 0) {
    for (let i = 0; i < revealed.length * 2; i++) {
      const point =
        revealed[Math.floor(Reflect.apply(effects.getRandom(actor), void 0, []) * revealed.length)];
      const [x, y] = point.split(',').map(Number);
      if (Reflect.apply(effects.getAvailablePosition(actor), void 0, [x, y])) return { x, y };
    }
  }
  return null;
}

function mazeSpawn(actor, { world, effects }) {
  const rooms = world.rooms.filter((room) => room && actor.visitedRooms.has(room.id) && room.类型 === '房间');
  if (rooms.length > 0) {
    for (let i = 0; i < 50; i++) {
      const room = rooms[Math.floor(Reflect.apply(effects.getRandom(actor), void 0, []) * rooms.length)];
      const x = room.x + Math.floor(Reflect.apply(effects.getRandom(actor), void 0, []) * room.w);
      const y = room.y + Math.floor(Reflect.apply(effects.getRandom(actor), void 0, []) * room.h);
      if (Reflect.apply(effects.getAvailablePosition(actor), void 0, [x, y])) return { x, y };
    }
  }
  return null;
}

function placeExploredRespawn(actor, ports) {
  let x = actor.spawnPosition.x;
  let y = actor.spawnPosition.y;
  let found = false;
  if (
    actor.checkpoint &&
    Reflect.apply(ports.effects.getAvailablePosition(actor), void 0, [
      actor.spawnPosition.x,
      actor.spawnPosition.y,
    ])
  ) {
    x = actor.spawnPosition.x;
    y = actor.spawnPosition.y;
    found = true;
  }
  let candidate;
  if (!found && ports.world.generator === 'cave') candidate = caveSpawn(actor, ports);
  else if (!found && ports.world.generator === 'maze') candidate = mazeSpawn(actor, ports);
  if (candidate) {
    x = candidate.x;
    y = candidate.y;
  }
  actor.position.x = x;
  actor.position.y = y;
}

function placeCorridorRespawn(actor, { world, data, effects }) {
  const size = specialRespawnLevels.corridorSize;
  const offsetX = Math.floor((world.size - size) / 2);
  const offsetY = Math.floor((world.size - size) / 2);
  let x, y;
  do {
    x = offsetX + Math.floor(Reflect.apply(effects.getRandom(actor), void 0, []) * size);
    y = offsetY + Math.floor(Reflect.apply(effects.getRandom(actor), void 0, []) * size);
  } while (world.cells[y]?.[x]?.背景类型 !== data.cellTypes.走廊);
  actor.position.x = x;
  actor.position.y = y;
}

function finalRoomSpawn(actor, room, { world, types, effects }) {
  // Legacy budget counts available cells only; unavailable draws do not advance it.
  for (let i = 0; i < 50; ) {
    const x = room.x + Math.floor(Reflect.apply(effects.getRandom(actor), void 0, []) * room.w);
    const y = room.y + Math.floor(Reflect.apply(effects.getRandom(actor), void 0, []) * room.h);
    if (Reflect.apply(effects.getAvailablePosition(actor), void 0, [x, y, false])) {
      if (room.名称 === '最终秘室') {
        const boss = world.monsters.find((monster) => monster instanceof types.throneGuardian);
        if (boss && Reflect.apply(effects.getGridPath(actor), void 0, [x, y, boss.x, boss.y, 999])) {
          return { x, y };
        }
      } else return { x, y };
      i++;
    }
  }
  return null;
}

function placeFinalRoomRespawn(actor, ports) {
  const roomId = ports.world.roomMap[actor.position.y][actor.position.x];
  const room = ports.world.rooms.find((candidate) => candidate.id === roomId);
  let x = actor.spawnPosition.x;
  let y = actor.spawnPosition.y;
  const candidate = room ? finalRoomSpawn(actor, room, ports) : null;
  if (candidate) {
    x = candidate.x;
    y = candidate.y;
  } else if (room) {
    x = room.x + Math.floor(room.w / 2);
    y = room.y + Math.floor(room.h / 2);
  }
  actor.position.x = x;
  actor.position.y = y;
}

/** Policy order is significant: configured cave/maze respawn precedes special floors. */
export function placeRespawningPlayer(actor, ports) {
  if (
    ports.data.randomCaveRespawn &&
    (ports.world.generator === 'cave' || ports.world.generator === 'maze')
  ) {
    placeExploredRespawn(actor, ports);
  } else if (ports.world.floor === specialRespawnLevels.corridor) {
    placeCorridorRespawn(actor, ports);
  } else if (ports.world.floor === specialRespawnLevels.finalRoom) {
    placeFinalRoomRespawn(actor, ports);
  } else {
    actor.position.x = actor.spawnPosition.x;
    actor.position.y = actor.spawnPosition.y;
  }
}
