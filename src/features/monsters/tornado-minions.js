import { shuffleInPlace } from '../../core/shuffle.js';
function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Tornado actor does not match ports');
}

export function summonTornado(actor, monster, ports) {
  assertActor(actor, ports);
  const directions = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  shuffleInPlace(directions, () => invoke(ports.effects.getRandom, actor, []));

  for (const [dx, dy] of directions) {
    const x = monster.x + dx;
    const y = monster.y + dy;
    if (
      x >= 0 &&
      x < ports.world.dungeonSize &&
      y >= 0 &&
      y < ports.world.dungeonSize &&
      invoke(ports.effects.getPositionAvailable, actor, [x, y, false])
    ) {
      const minion = new monster.召唤物类({
        x,
        y,
        房间ID: monster.房间ID,
        状态: ports.data.monsterStates.活跃,
        强化: monster.强化,
      });
      invoke(ports.effects.getPlaceMonster, actor, [minion, x, y]);
      monster.当前召唤物列表.push(minion);
      invoke(ports.effects.getAddLog, actor, [`${monster.类型} 释放了一个旋风！`, '信息']);
      invoke(ports.effects.getPlanCellEffects, actor, [
        monster.当前召唤物列表.slice(-1).map((entry) => ({ x: entry.x, y: entry.y })),
        'ADD8E6',
        0,
      ]);
      return true;
    }
  }
  return false;
}

export function moveTornadoMaster(actor, monster, ports, summon, moveBase) {
  assertActor(actor, ports);
  const status = ports.world.monsterStatuses.get(monster);
  if (status?.类型 === '冻结') return;
  if (monster.当前生命值 <= 0) return;

  monster.当前召唤物列表 = monster.当前召唤物列表.filter((minion) => minion && minion.当前生命值 > 0);
  if (monster.受伤冻结回合剩余 > 0) {
    monster.受伤冻结回合剩余--;
    ports.ui.hideHealthBar(monster);
    return;
  }

  if (monster.召唤冷却剩余 > 0) monster.召唤冷却剩余--;
  if (monster.召唤冷却剩余 <= 0 && monster.当前召唤物列表.length < monster.最大召唤物数量) {
    if (summon()) {
      monster.召唤冷却剩余 = monster.召唤冷却;
      ports.ui.hideHealthBar(monster);
      return;
    }
  }

  moveBase();
  ports.ui.hideHealthBar(monster);
}

export function attackTornadoMaster(attackBase) {
  attackBase();
  return true;
}

export function damageTornadoMasterOnDeath(monster, damageBase) {
  const originalHealth = monster.当前生命值;
  damageBase();
  if (originalHealth > 0 && monster.当前生命值 <= 0) {
    monster.当前召唤物列表.forEach((minion) => {
      if (minion && minion.当前生命值 > 0) minion.受伤(minion.生命值 * 2, '召唤者死亡');
    });
    monster.当前召唤物列表 = [];
  }
}

export function removeTornadoMinion(monster, ports) {
  monster.恢复背景类型();
  ports.ui.removeHealthBar(monster);
  ports.world.allMonsters = ports.world.allMonsters.filter((entry) => entry !== monster);
  invoke(ports.effects.getDrawWorld, ports.actor, []);
}

/** `body` is the player it ran into: the actor, or another player's body in co-op. */
export function triggerTornadoMinion(actor, monster, ports, body = actor) {
  assertActor(actor, ports);
  if (!body || ports.targeting.canTargetActor?.(body) === false) return false;
  const targetCurrent = ports.targeting.captureActor?.(body) ?? (() => true);
  if (body === actor)
    invoke(ports.effects.getAddLog, actor, [`${monster.类型} 撞到了你，释放了气流！`, '警告']);
  monster.受伤(monster.生命值 * 2, '效果触发');
  removeTornadoMinion(monster, ports);
  const centerX = monster.x;
  const centerY = monster.y;

  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const x = centerX + dx;
      const y = centerY + dy;
      if (x >= 0 && x < ports.world.dungeonSize && y >= 0 && y < ports.world.dungeonSize) {
        const cell = ports.world.dungeon[y][x];
        if (cell && !ports.data.blockingBackgroundTypes.includes(cell.背景类型) && !cell.关联物品) {
          const tornadoItem = new ports.types.tornadoItem({});
          if (invoke(ports.effects.getPlaceItem, actor, [tornadoItem, x, y])) {
            tornadoItem.x = x;
            tornadoItem.y = y;
            ports.world.allTimers.push(tornadoItem);
            invoke(ports.effects.getPlanCellEffects, actor, [[{ x, y }], '90EE90']);
          }
        }
      }
    }
  }

  if (!targetCurrent()) return false;
  const Status = ports.effects.getStatusType(body);
  new Status('眩晕', ports.effects.getStunColor(actor), ports.effects.getStunIcon(actor), 2);
}

export function moveTornadoMinion(actor, monster, ports) {
  assertActor(actor, ports);
  if (monster.当前生命值 <= 0) return;

  monster.生命周期--;
  if (monster.生命周期 <= 0) {
    monster.受伤(monster.生命值 * 2, '生命周期结束');
    invoke(ports.effects.getAddLog, actor, [`${monster.类型} 消散了。`, '信息']);
    removeTornadoMinion(monster, ports);
    return;
  }

  const target = ports.targeting.choose(actor, monster);
  if (!target) {
    monster.目标路径 = null;
    return false;
  }
  const { x, y } = target;
  // Several players: it chases the nearest one; whoever stands where it lands is caught.
  const body = typeof ports.targeting.bodyAt === 'function' ? ports.targeting.bodyAt(actor, x, y) : actor;
  if (!body) return false;
  if (monster.x === x && monster.y === y) triggerTornadoMinion(actor, monster, ports, body);
  monster.目标路径 = ports.navigation.findTargetPath(actor, monster, x, y);
  if (monster.当前生命值 <= 0) return;
  if (ports.world.roomMap[body.position.y][body.position.x] === 0) return;
  if (
    !monster.目标路径?.length ||
    (invoke(ports.effects.getRandom, actor, []) > monster.移动率 &&
      !invoke(ports.effects.getAnimationsEnabled, actor, [])) ||
    monster.跟踪距离 < monster.目标路径.length
  ) {
    monster.追击玩家中 = false;
    return;
  }

  const oldX = monster.x;
  const oldY = monster.y;
  const next = monster.目标路径[Math.min(monster.移动距离 - 1, monster.目标路径.length - 1)];
  if (next) {
    const dx = next.x - monster.x;
    const dy = next.y - monster.y;
    const finalPosition = ports.movement.plan(actor, monster, dx, dy);
    if (!finalPosition) return;
    ports.world.moveMonster(monster, oldX, oldY, finalPosition.x, finalPosition.y);
  }
  if (monster.x === x && monster.y === y) {
    triggerTornadoMinion(actor, monster, ports, body);
    return;
  }
  ports.ui.hideHealthBar(monster);
}

export function attackTornadoMinion(actor, monster, ports) {
  assertActor(actor, ports);
  const target = ports.targeting.choose(actor, monster);
  if (!target) return false;
  const { x, y } = target;
  if (monster.x === x && monster.y === y)
    triggerTornadoMinion(
      actor,
      monster,
      ports,
      typeof ports.targeting.bodyAt === 'function' ? ports.targeting.bodyAt(actor, x, y) : actor,
    );
  return false;
}

export function rejectTornadoStatus(status) {
  status.移除状态();
  return false;
}
