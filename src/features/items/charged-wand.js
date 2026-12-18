import { shuffleInPlace } from '../../core/shuffle.js';
import { spendEnergy } from '../player/actor-resources.js';

const casting = new WeakSet();

function assertActor(actor, ports) {
  if (actor == null || actor !== ports.actor)
    throw new TypeError('Charged wand requires this runtime local actor');
  ports.check?.();
}

function invoke(effect, actor, ports, args = []) {
  assertActor(actor, ports);
  const method = ports.effects[effect](actor);
  assertActor(actor, ports);
  const result = Reflect.apply(method, undefined, args);
  assertActor(actor, ports);
  return result;
}

export function useChargedWand(actor, item, targets, paths, userPosition, ports) {
  if (casting.has(item)) return false;
  casting.add(item);
  try {
    return castChargedWand(actor, item, targets, paths, userPosition, ports);
  } finally {
    casting.delete(item);
  }
}

function castChargedWand(actor, item, targets, paths, userPosition, ports) {
  assertActor(actor, ports);
  if (userPosition === undefined) userPosition = actor.position;
  if (userPosition instanceof ports.types.getPetType(actor)) return;
  if (ports.canStart && !ports.canStart(userPosition)) return false;
  if (item.自定义数据.get('冷却剩余') > 0) {
    invoke('getNotify', actor, ports, ['魔杖还在充能！', '警告']);
    return false;
  }
  // Refusals come before payment: v1535 took the 80 energy and then refused on boss floors
  // (bugfix audit refuse-before-paying).
  if (ports.world.currentFloor % 5 === 0 && ports.world.currentFloor > 0) {
    invoke('getNotify', actor, ports, ['当前地牢无法使用充能魔杖', '错误']);
    return false;
  }
  const data = item.自定义数据;
  const cooldown = ports.getCooldown ? ports.getCooldown() : item.最终冷却回合;
  assertActor(actor, ports);
  if (!Number.isFinite(cooldown) || cooldown < 0) return false;
  const paid = ports.spendEnergy
    ? ports.spendEnergy(data.get('能量消耗'))
    : spendEnergy(actor, data.get('能量消耗'), false, ports.resources);
  assertActor(actor, ports);
  if (!paid) {
    invoke('getNotify', actor, ports, ['能量不足！', '错误']);
    return false;
  }

  const effects = ['不伤玩家爆炸', '召唤植物', '大同', '分散'];
  const selected = effects[Math.floor(invoke('getRandom', actor, ports) * effects.length)];
  const method = {
    不伤玩家爆炸: '执行爆炸',
    召唤植物: '召唤植物',
    大同: '大同',
    分散: '分散',
  }[selected];
  if (method) ports.effects.invokeSkill(actor, item, method);
  assertActor(actor, ports);
  data.set('耐久', data.get('耐久') - 1);
  // Native safe destruction clears the whole Map and identity. Settle first, destroy last.
  data.set('冷却剩余', cooldown);
  if (data.get('耐久') <= 0) invoke('getDestroyItem', actor, ports, [item.唯一标识, true]);
  invoke('getRefreshEquipment', actor, ports);
  return true;
}

function liveTarget(monster, ports) {
  return monster?.当前生命值 > 0 && (ports.monsters?.canTarget?.(monster) ?? true);
}

function snapshotTargets(actor, ports, radius, circle = false) {
  const found = new Set();
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++) {
      if (circle && dx * dx + dy * dy > radius * radius) continue;
      const x = actor.position.x + dx,
        y = actor.position.y + dy;
      const selected = ports.world.dungeon[y]?.[x]?.关联怪物;
      const target = ports.monsters?.resolveTarget ? ports.monsters.resolveTarget(selected) : selected;
      if (liveTarget(target, ports)) found.add(target);
    }
  return [...found];
}

function moveSingleMonster(actor, monster, x, y, ports, animate) {
  if (!liveTarget(monster, ports)) return false;
  const oldX = monster.x,
    oldY = monster.y;
  monster.恢复背景类型();
  assertActor(actor, ports);
  monster.x = x;
  monster.y = y;
  monster.保存新位置类型(x, y);
  assertActor(actor, ports);
  ports.world.dungeon[y][x].类型 = ports.data.monsterCellType;
  ports.world.dungeon[y][x].关联怪物 = monster;
  if (animate) {
    monster.处理地形效果();
    assertActor(actor, ports);
    if (liveTarget(monster, ports))
      ports.world.monsterAnimations.set(monster, {
        旧逻辑X: oldX,
        旧逻辑Y: oldY,
        目标逻辑X: x,
        目标逻辑Y: y,
        视觉X: oldX,
        视觉Y: oldY,
        动画开始时间: invoke('getNow', actor, ports),
        正在动画: true,
      });
  } else ports.world.monsterAnimations.delete(monster);
  return true;
}

export function executeChargedWandExplosion(actor, item, ports) {
  assertActor(actor, ports);
  const radius = 4;
  const coordinates = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.sqrt(dx * dx + dy * dy) <= radius)
        coordinates.push({ x: actor.position.x + dx, y: actor.position.y + dy });
    }
  }
  const monsters = snapshotTargets(actor, ports, radius, true);
  invoke('getPlanCellEffects', actor, ports, [coordinates, '8A2BE2', 20]);
  for (const monster of monsters) {
    if (!liveTarget(monster, ports)) continue;
    if (ports.monsters?.damage) ports.monsters.damage(monster, 25, item.名称);
    else monster.受伤(25, item.名称);
    assertActor(actor, ports);
    if (liveTarget(monster, ports) && ports.world.dungeon[monster.y]?.[monster.x]?.关联怪物 === monster) {
      const x = monster.x,
        y = monster.y;
      const dx = x - actor.position.x;
      const dy = y - actor.position.y;
      let dirX = 0;
      let dirY = 0;
      if (Math.abs(dx) > Math.abs(dy)) dirX = Math.sign(dx);
      else if (Math.abs(dy) > Math.abs(dx)) dirY = Math.sign(dy);
      else if (dx !== 0) dirX = Math.sign(dx);
      else if (dy !== 0) dirY = Math.sign(dy);

      if (dirX !== 0 || dirY !== 0) {
        if (ports.monsters?.knockback) {
          ports.monsters.knockback(monster, dirX, dirY);
          assertActor(actor, ports);
          continue;
        }
        const { x: finalX, y: finalY } = monster.计算最大甩飞位置(x, y, dirX, dirY, 1);
        assertActor(actor, ports);
        if (finalX !== x || finalY !== y) {
          moveSingleMonster(actor, monster, finalX, finalY, ports, true);
        }
      }
    }
  }
  invoke('getNotify', actor, ports, ['魔杖释放了一股强大的能量波！', '成功']);
}

export function summonChargedWandPlants(actor, item, ports) {
  assertActor(actor, ports);
  const summonLimit = 5 + (item.强化 ? 2 : 0);
  let summoned = 0;
  const directions = [
    [0, -2],
    [2, 0],
    [0, 2],
    [-2, 0],
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  shuffleInPlace(directions, () => invoke('getRandom', actor, ports));
  for (const [dx, dy] of directions) {
    if (summoned >= summonLimit) break;
    const x = actor.position.x + dx;
    const y = actor.position.y + dy;
    if (invoke('getPositionAvailable', actor, ports, [x, y, false])) {
      const Plant = ports.types.getMagicRangedPlantType(actor);
      const plant = new Plant({ 强化: item.强化 });
      assertActor(actor, ports);
      ports.preparePlant?.(plant);
      if (invoke('getPlaceItem', actor, ports, [plant, x, y])) {
        if (!ports.world.timers.includes(plant)) ports.world.timers.push(plant);
        ports.registerPlant?.(plant);
        summoned++;
      }
    }
  }
  invoke('getNotify', actor, ports, [`魔杖召唤了 ${summoned} 株魔力植物！`, '成功']);
}

function returnThiefLoot(actor, thief, ports) {
  if (thief.偷到的金币 > 0) {
    const Gold = ports.types.getGoldType(actor);
    const gold = new Gold({ 数量: thief.偷到的金币 });
    if (invoke('getPlaceItem', actor, ports, [gold, thief.x, thief.y])) {
      invoke('getLog', actor, ports, [`${thief.类型} 变形前掉落了 ${thief.偷到的金币} 金币！`, '成功']);
    } else {
      invoke('getCollectItem', actor, ports, [gold, true]);
      invoke('getLog', actor, ports, [`${thief.偷到的金币} 金币已返还给你！`, '成功']);
    }
  }
  thief.偷到的武器列表.forEach((weapon) => {
    if (invoke('getPlaceItem', actor, ports, [weapon, thief.x, thief.y])) {
      invoke('getLog', actor, ports, [`${thief.类型} 变形前掉落了 ${weapon.获取名称()}！`, '成功']);
    } else if (invoke('getCollectItem', actor, ports, [weapon, true])) {
      invoke('getLog', actor, ports, [`${weapon.获取名称()} 已返回你的背包！`, '成功']);
    } else {
      invoke('getLog', actor, ports, [`背包已满，${weapon.获取名称()} 消失了...`, '错误']);
    }
  });
}

export function unifyChargedWandMonsters(actor, ports) {
  assertActor(actor, ports);
  const radius = 5;
  let affected = 0;
  for (const oldMonster of snapshotTargets(actor, ports, radius)) {
    if (liveTarget(oldMonster, ports) && oldMonster.类型 !== '怪物') {
      const { x, y } = oldMonster;
      const Monster = ports.types.getMonsterType(actor);
      const replacement = new Monster({
        x,
        y,
        房间ID: oldMonster.房间ID,
        状态: ports.data.activeMonsterState,
        当前生命值: Math.min(oldMonster.当前生命值, 23),
        基础生命值: 23,
      });
      assertActor(actor, ports);
      let placed;
      if (ports.monsters?.replace) placed = ports.monsters.replace(oldMonster, replacement);
      else {
        oldMonster.恢复背景类型();
        ports.world.monsters = ports.world.monsters.filter((monster) => monster !== oldMonster);
        ports.world.monsterStatuses.delete(oldMonster);
        ports.world.monsterAnimations.delete(oldMonster);
        placed = invoke('getPlaceMonster', actor, ports, [replacement, x, y]);
      }
      assertActor(actor, ports);
      if (placed) {
        if (oldMonster instanceof ports.types.getThiefType(actor)) returnThiefLoot(actor, oldMonster, ports);
        affected++;
      }
    }
  }
  if (affected > 0) {
    invoke('getPlanCellEffects', actor, ports, [[{ x: actor.position.x, y: actor.position.y }], 'FFFFFF']);
    invoke('getNotify', actor, ports, [`大同之光净化了 ${affected} 只怪物！`, '成功']);
  } else invoke('getNotify', actor, ports, ['什么都没发生...', '信息']);
}

export function scatterChargedWandMonsters(actor, ports) {
  assertActor(actor, ports);
  const radius = 8;
  const monsters = snapshotTargets(actor, ports, radius);
  if (monsters.length === 0) {
    invoke('getNotify', actor, ports, ['附近没有怪物可以分散。', '信息']);
    return;
  }

  let moved = 0;
  for (const monster of monsters) {
    if (!liveTarget(monster, ports)) continue;
    for (let attempts = 0; attempts < 200; attempts++) {
      const newX = Math.floor(invoke('getRandom', actor, ports) * ports.world.dungeonSize);
      const newY = Math.floor(invoke('getRandom', actor, ports) * ports.world.dungeonSize);
      if (Math.abs(newX - actor.position.x) + Math.abs(newY - actor.position.y) < 15) continue;
      const available = ports.monsters?.canMove
        ? ports.monsters.canMove(monster, newX, newY)
        : invoke('getPositionAvailable', actor, ports, [newX, newY, false]);
      if (!available) continue;
      const placed = ports.monsters?.move
        ? ports.monsters.move(monster, newX, newY, false)
        : moveSingleMonster(actor, monster, newX, newY, ports, false);
      assertActor(actor, ports);
      if (placed) moved++;
      break;
    }
  }
  invoke('getNotify', actor, ports, [`强大的能量将 ${moved} 只怪物传送到了未知的地方！`, '成功']);
  invoke('getRender', actor, ports);
}
