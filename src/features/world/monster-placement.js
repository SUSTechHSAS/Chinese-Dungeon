import { finishCentipedeBodyPlacement } from '../monsters/centipede-formation.js';

function invoke(callback, receiver, ...args) {
  return Reflect.apply(callback, receiver, args);
}

/** Place one monster footprint while retaining item-cell admission and draw order. */
export function placeMonsterInCell(monster, x, y, ports) {
  // Floor generation places giants through this single-cell path. v1535 checked and claimed only
  // the top-left cell, so the other three body cells stayed open to monsters, items and walls
  // until the giant first moved and overwrote them (bugfix audit giant-footprint-placement).
  // The parts stay off the monster list, as on generated floors; the giant moves them.
  const offsets =
    Array.isArray(monster.部位列表) && Array.isArray(monster.部位偏移) ? monster.部位偏移 : null;
  if (
    offsets &&
    !offsets.every(({ dx, dy }) =>
      invoke(ports.placement.getPositionAvailable(), ports.legacyReceiver, x + dx, y + dy, false),
    )
  )
    return false;
  if (
    invoke(ports.placement.getPositionAvailable(), ports.legacyReceiver, x, y, false) ||
    (ports.world.dungeon[y][x].类型 == ports.data.itemCellType &&
      !ports.world.dungeon[y][x].关联物品?.阻碍怪物)
  ) {
    ports.world.dungeon[y][x].类型 = ports.data.monsterCellType;
    ports.world.dungeon[y][x].关联怪物 = monster;
    monster.x = x;
    monster.y = y;
    monster.房间ID = ports.world.roomMap[y][x];
    if (offsets)
      monster.部位列表.forEach((part, index) => {
        const offset = offsets[index];
        if (!part || !offset) return;
        part.x = x + offset.dx;
        part.y = y + offset.dy;
        ports.world.dungeon[part.y][part.x].类型 = ports.data.monsterCellType;
        ports.world.dungeon[part.y][part.x].关联怪物 = part;
      });
    ports.world.monsters.push(monster);
    finishCentipedeBodyPlacement(monster);
    invoke(ports.presentation.getDraw(), ports.legacyReceiver);
    return true;
  }
  return false;
}

/** Validate and place the four cells owned by a giant monster. */
export function placeGiant(giant, x, y, ports) {
  const area = [
    { x, y },
    { x: x + 1, y },
    { x, y: y + 1 },
    { x: x + 1, y: y + 1 },
  ];

  for (const position of area) {
    if (
      !invoke(ports.placement.getPositionAvailable(), ports.legacyReceiver, position.x, position.y, false)
    ) {
      return false;
    }
  }

  giant.保存新位置类型(x, y);
  // The giant-aware cell placement writes the parts too. v1535 also pushed each part onto the
  // monster list here, so room-spawned giants were saved as giant + three standalone parts that
  // came back without their giant (bugfix audit giant-footprint-placement).
  invoke(ports.placement.getPlaceMonsterInCell(), ports.legacyReceiver, giant, x, y);

  return true;
}

/** Try room cells with the distinct giant and ordinary-monster retry policies. */
export function placeMonsterInRoom(monster, room, ports) {
  if (!monster || !room) {
    ports.console.error('放置怪物到房间：无效的怪物实例或目标房间。');
    return false;
  }

  if (monster instanceof ports.types.giantMonster) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const randomX = room.x + Math.floor(ports.random() * (room.w - 2));
      const randomY = room.y + Math.floor(ports.random() * (room.h - 2));
      if (invoke(ports.placement.getPlaceGiant(), ports.legacyReceiver, monster, randomX, randomY)) {
        monster.房间ID = room.id;
        return true;
      }
    }
    ports.console.warn(`在房间 ${room.id} 多次尝试后未能放置巨人怪物。`);
    return false;
  }

  let placed = false;
  const maxAttempts = room.w * room.h * 2;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const randomX = room.x + Math.floor(ports.random() * room.w);
    const randomY = room.y + Math.floor(ports.random() * room.h);

    if (invoke(ports.placement.getPositionAvailable(), ports.legacyReceiver, randomX, randomY, false)) {
      if (invoke(ports.placement.getPlaceMonsterInCell(), ports.legacyReceiver, monster, randomX, randomY)) {
        monster.房间ID = room.id;
        invoke(ports.presentation.getDraw(), ports.legacyReceiver);
        placed = true;
        break;
      }
    }
  }

  if (!placed) {
    ports.console.warn(
      `在房间 ${room.id} (${room.类型 || '未知类型'}) 中多次尝试后未能放置怪物 ${
        monster.类型
      }。房间可能已满或无合适位置。`,
    );
  }
  return placed;
}
