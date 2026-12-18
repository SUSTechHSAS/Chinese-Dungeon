import { captureRoomChallengePlacement } from './monster-cohort.js';

function collectDefaultMonsterPool(ports, level) {
  const pool = [];
  for (let i = 0; i <= level; i++) {
    if (ports.world.怪物引入计划.has(i)) {
      ports.world.怪物引入计划.get(i).forEach((definition) => {
        if (!pool.some((entry) => entry.类.name === definition.类.name)) pool.push(definition);
      });
    }
  }
  return pool;
}

function selectMonsterPool(ports, room) {
  let pool;
  let level = room.挑战状态?.挑战怪物层级 ?? ports.world.当前层数;
  const { monsters: allMonsters } = Reflect.apply(ports.effects.getCatalog(ports.actor), undefined, []);
  if (room.挑战状态?.候选怪物池 && room.挑战状态.候选怪物池.length > 0) {
    pool = allMonsters.filter((definition) => room.挑战状态.候选怪物池.includes(definition.类.name));
    if (pool.length === 0) {
      ports.console.warn(`挑战房间 ${room.id} 的自定义怪物池无效或为空，回退到默认怪物池。`);
      pool = collectDefaultMonsterPool(ports, level);
    } else {
      level = 3;
    }
  } else {
    pool = collectDefaultMonsterPool(ports, level);
  }
  return { pool, level };
}

function selectMonsterDefinition(ports, pool) {
  if (pool[0].权重 !== undefined) {
    const total = pool.reduce((sum, definition) => sum + definition.权重, 0);
    let random = Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []) * total;
    let selected = pool[0];
    for (const definition of pool) {
      if (random <= definition.权重) {
        selected = definition;
        break;
      }
      random -= definition.权重;
    }
    return selected;
  }
  return pool[Math.floor(Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []) * pool.length)];
}

function placeChallengeMonster(ports, room, definition, level) {
  const receipt = captureRoomChallengePlacement(ports, room);
  for (let attempt = 0; attempt < 20; attempt++) {
    if (!receipt.current()) return false;
    const x =
      room.x + Math.floor(Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []) * room.w);
    const y =
      room.y + Math.floor(Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []) * room.h);
    if (Reflect.apply(ports.effects.getIsPositionAvailable(ports.actor), undefined, [x, y, true])) {
      const chance = 0.15 + level * 0.025 + room.挑战状态.当前波次 * 0.06;
      const attack =
        (definition.类.prototype.基础攻击力 || 3) +
        Math.floor(level / 4) +
        Math.floor(room.挑战状态.当前波次 / 2);
      const health = (definition.类.prototype.基础生命值 || 20) + level * 2 + room.挑战状态.当前波次 * 4;
      // Constructor selection precedes room.id, RNG and active-state reads.
      const Constructor = definition.类;
      const monster = new Constructor({
        x,
        y,
        房间ID: room.id,
        强化: Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []) < chance,
        状态: ports.data.怪物状态.活跃,
        基础攻击力: attack,
        基础生命值: health,
      });
      monster.基础生命值 = health;
      monster.当前生命值 = monster.基础生命值;
      const placed = Reflect.apply(ports.effects.getPlaceMonster(ports.actor), undefined, [monster, x, y]);
      if (!receipt.commit(monster, Constructor, x, y, placed)) {
        if (!receipt.current()) return false;
        continue;
      }
      Reflect.apply(ports.effects.getDrawHealth(ports.actor, monster), monster, []);
      return;
    }
  }
}

export function spawnRoomChallengeMonsters(ports, room, count) {
  const { pool, level } = selectMonsterPool(ports, room);
  if (pool.length === 0) {
    ports.console.warn(`挑战房间 ${room.id} 在层数 ${level} 无法找到合适的怪物生成。`);
    return;
  }
  for (let i = 0; i < count; i++) {
    const definition = selectMonsterDefinition(ports, pool);
    if (placeChallengeMonster(ports, room, definition, level) === false) return;
  }
}
