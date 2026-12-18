import { shuffleInPlace } from '../../core/shuffle.js';
const escapeDirections = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

function assertActor(actor, ports) {
  if (actor !== ports.actor) throw new TypeError('Summoner action requires this runtime local actor');
}

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

export function initializeSummonerState(config, getRandom) {
  const summonCooldown = config.召唤冷却 ?? 3 + (config.强化 ? -1 : 0);
  return {
    召唤冷却: summonCooldown,
    召唤冷却剩余: config.召唤冷却剩余 ?? Math.floor(getRandom().call(void 0) * summonCooldown),
    最大召唤物数量: config.最大召唤物数量 ?? 2 + (config.强化 ? 1 : 0),
  };
}

export function findSummonerEscape(actor, monster, targetX, targetY, range, ports) {
  assertActor(actor, ports);
  let safest = null;
  const queue = [{ x: monster.x, y: monster.y, 距离: 0 }];
  const size = ports.world.地牢大小;
  const visited = new Uint8Array(size * size);
  visited[monster.y * size + monster.x] = 1;
  const startingRoom = ports.world.房间地图[monster.y][monster.x];
  let head = 0;

  while (head < queue.length) {
    const current = queue[head++];
    const targetDistance = Math.abs(current.x - targetX) + Math.abs(current.y - targetY);
    if (
      current.距离 <= range &&
      targetDistance > Math.abs(monster.x - targetX) + Math.abs(monster.y - targetY)
    ) {
      const room = ports.world.房间地图[current.y][current.x];
      if (
        room === startingRoom ||
        room === -1 ||
        (actor.visitedRooms.has(room) && ports.world.房间列表[room]?.类型?.slice(0, 2) !== '隐藏')
      ) {
        if (Reflect.apply(monster.位置合法, monster, [current.x, current.y])) {
          if (!safest || targetDistance > safest.距离目标)
            safest = { x: current.x, y: current.y, 距离目标: targetDistance };
        }
      }
    }

    if (current.距离 >= range) continue;
    for (const { dx, dy } of escapeDirections) {
      const x = current.x + dx;
      const y = current.y + dy;
      if (x < 0 || x >= size || y < 0 || y >= size) continue;
      const key = y * size + x;
      if (visited[key]) continue;

      const source = ports.world.地牢[current.y]?.[current.x];
      const destination = ports.world.地牢[y]?.[x];
      const direction = invoke(ports.effects.getMoveDirection, actor, [current.x, current.y, x, y]);
      if (destination.isOneWay && direction !== destination.oneWayAllowedDirection) continue;
      if (
        source &&
        destination &&
        ![ports.data.单元格类型.墙壁, ports.data.单元格类型.上锁的门].includes(destination.背景类型) &&
        invoke(ports.effects.getCheckMovement, actor, [current.x, current.y, x, y]) &&
        Reflect.apply(monster.位置合法, monster, [x, y])
      ) {
        visited[key] = 1;
        queue.push({ x, y, 距离: current.距离 + 1 });
      }
    }
  }

  return safest;
}

export function summonMinions(actor, monster, ports) {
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
  let summoned = 0;
  const needed = 1 + (monster.强化 ? Math.floor(invoke(ports.effects.getRandom, actor, []) * 2) : 0);

  for (let i = 0; i < needed; i++) {
    let placed = false;
    shuffleInPlace(directions, () => invoke(ports.effects.getRandom, actor, []));
    for (const [dx, dy] of directions) {
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (
        x >= 0 &&
        x < ports.world.地牢大小 &&
        y >= 0 &&
        y < ports.world.地牢大小 &&
        invoke(ports.effects.getPositionAvailable, actor, [x, y, false]) &&
        invoke(ports.effects.getCheckStraightMovement, actor, [monster.x, monster.y, x, y, true])
      ) {
        const minion = new monster.召唤物类({
          x,
          y,
          房间ID: monster.房间ID,
          状态: ports.data.怪物状态.活跃,
          召唤者: monster,
          强化: monster.强化,
        });
        invoke(ports.effects.getPlaceMonster, actor, [minion, x, y]);
        minion.处理地形效果();
        monster.当前召唤物列表.push(minion);
        summoned++;
        placed = true;
        break;
      }
    }
    if (!placed && i === 0) return false;
    if (!placed && i > 0) break;
  }

  if (summoned > 0) {
    invoke(ports.effects.getAddLog, actor, [`${monster.类型} 召唤了 ${summoned} 个 幽灵奴仆！`, '信息']);
    invoke(ports.effects.getPlanCellEffects, actor, [
      monster.当前召唤物列表.slice(-summoned).map((minion) => ({ x: minion.x, y: minion.y })),
      '8A2BE2',
      0,
    ]);
    return true;
  }
  return false;
}

export function moveSummonerMonster(actor, monster, ports, moveBase) {
  assertActor(actor, ports);
  const status = ports.world.怪物状态表.get(monster);
  if (status?.类型 === '冻结') return;
  if (monster.当前生命值 <= 0) return;

  monster.当前召唤物列表 = monster.当前召唤物列表.filter((minion) => minion && minion.当前生命值 > 0);
  if (monster.受伤冻结回合剩余 > 0) {
    monster.受伤冻结回合剩余--;
    monster.绘制血条();
    return;
  }

  if (monster.召唤冷却剩余 > 0) monster.召唤冷却剩余--;

  if (status?.类型 === '魅惑') {
    const target = monster.寻找最近怪物目标();
    if (target) {
      const escape = findSummonerEscape(actor, monster, target.x, target.y, 5, ports);
      if (escape) {
        monster.目标路径 = ports.navigation.findPath(actor, monster, escape.x, escape.y);
        if (monster.目标路径) moveBase();
      }
    }
    monster.绘制血条();
    return;
  }

  if (monster.召唤冷却剩余 <= 0 && monster.当前召唤物列表.length < monster.最大召唤物数量) {
    if (summonMinions(actor, monster, ports)) monster.召唤冷却剩余 = monster.召唤冷却;
  }

  const focus = ports.targeting?.nearest ? ports.targeting.nearest(actor, monster) : actor;
  if (!focus) return;
  const distance = Math.abs(monster.x - focus.position.x) + Math.abs(monster.y - focus.position.y);
  if (distance <= monster.基础攻击范围 + 5) {
    const escape = findSummonerEscape(actor, monster, focus.position.x, focus.position.y, 15, ports);
    if (escape) {
      monster.目标路径 = ports.navigation.findPath(actor, monster, escape.x, escape.y);
      if (monster.目标路径) moveBase();
    }
  } else {
    const oldX = monster.x;
    const oldY = monster.y;
    if (invoke(ports.effects.getRandom, actor, []) < monster.移动率) {
      const directions = [
        [0, -1],
        [0, 1],
        [-1, 0],
        [1, 0],
      ];
      const [dx, dy] = directions[Math.floor(invoke(ports.effects.getRandom, actor, []) * 4)];
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (
        invoke(ports.effects.getCheckMovement, actor, [monster.x, monster.y, x, y]) &&
        invoke(ports.effects.getPositionAvailable, actor, [x, y, false])
      ) {
        ports.world.moveMonster(monster, oldX, oldY, x, y);
      }
    }
  }
  monster.绘制血条();
}

export function moveGhostMinion(actor, monster, ports, moveBase) {
  assertActor(actor, ports);
  if (monster.当前生命值 <= 0) return;
  monster.生命周期--;
  if (monster.生命周期 <= 0) {
    monster.受伤(monster.生命值 * 2, '生命周期结束');
    invoke(ports.effects.getAddLog, actor, [`${monster.类型} 消散了。`, '信息']);
    return;
  }

  if (
    (!monster.召唤者 || monster.召唤者.当前生命值 <= 0) &&
    invoke(ports.effects.getRandom, actor, []) < 0.1
  ) {
    monster.受伤(monster.生命值 * 2, '召唤者死亡');
    return;
  }

  const target = selectGhostMinionTarget(actor, ports, monster);
  if (!target) return;
  monster.目标路径 = ports.navigation.findPath(actor, monster, target.x, target.y);
  moveBase();
  monster.绘制血条();
}

/** A provided roster selector may return null; never turn an observer back into a target. */
export function selectGhostMinionTarget(actor, ports = null, monster = null) {
  const body = monster && ports?.targeting?.nearest ? ports.targeting.nearest(actor, monster) : actor;
  return body ? { x: body.position.x, y: body.position.y } : null;
}

export function attemptSummonerAttack(actor, monster, ports, attackBase) {
  assertActor(actor, ports);
  if (monster.召唤冷却剩余 <= 0 || monster.当前召唤物列表.length < monster.最大召唤物数量) return false;

  const charmed = ports.world.怪物状态表.get(monster)?.类型 === '魅惑';
  if (charmed) return attackBase();
  return attackBase();
}

export function resolveSummonerDeath(actor, monster, ports, damageBase) {
  assertActor(actor, ports);
  const originalHealth = monster.当前生命值;
  damageBase();
  if (originalHealth > 0 && monster.当前生命值 <= 0) {
    monster.当前召唤物列表.forEach((minion) => {
      if (minion && minion.当前生命值 > 0 && invoke(ports.effects.getRandom, actor, []) < 0.7) {
        minion.受伤(minion.生命值 * 2, '召唤者死亡');
        invoke(ports.effects.getAddLog, actor, [
          `${minion.类型} 随着 ${monster.类型} 的死亡而消散了。`,
          '信息',
        ]);
      }
    });
    monster.当前召唤物列表 = [];
  }
}
