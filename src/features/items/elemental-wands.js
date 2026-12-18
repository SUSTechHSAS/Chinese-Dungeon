import { settleWeaponUse } from '../combat/weapon-usage.js';
import { assertItemOwner } from './ownership.js';
import { readWeaponStat, weaponSettlementOptions } from '../combat/weapon-stats.js';
import {
  canWeaponAttackTarget,
  invokeWeaponMethod,
  selectWeaponMethod,
  selectWeaponTargetDamage,
} from '../combat/weapon-calls.js';

function assertActor(actor, ports, item) {
  if (!actor || actor !== ports.actor || !actor.position) {
    throw new TypeError('Elemental wand requires this runtime local actor');
  }
  assertItemOwner(actor, item);
  ports.scope?.check();
}

function call(effect, args) {
  return Reflect.apply(effect, void 0, args);
}

function setIceBlockCallbacks(item, ports) {
  item.更新倒计时 = function () {
    const remaining = this.自定义数据.get('倒计时') - 1;
    this.自定义数据.set('倒计时', remaining);
    if (remaining <= 0) {
      if (ports.world.dungeon[this.y]?.[this.x]?.环境 === ports.data.ice) {
        ports.world.dungeon[this.y][this.x].环境 = ports.data.water;
      }
      this.移除自身();
    }
  };
  item.移除自身 = function () {
    if (this.x !== null && this.y !== null && ports.world.dungeon[this.y]?.[this.x]?.关联物品 === this) {
      ports.world.dungeon[this.y][this.x].关联物品 = null;
    }
    ports.world.timers = ports.world.timers.filter((timer) => timer.唯一标识 !== this.唯一标识);
  };
}

export function useFrostWand(actor, item, targets, paths, userPosition, ports) {
  assertActor(actor, ports, item);
  if (item.堆叠数量 <= 0 || item.自定义数据.get('冷却剩余') > 0) return 0;

  const range = readWeaponStat(ports.scope, item, 'getFinalWeaponAttackRange', '最终攻击范围');
  const hitMonsters = new Set();
  let effectiveDamage = 0;
  const effectLayers = Array.from({ length: range + 1 }, () => []);
  const queue = [{ x: userPosition.x, y: userPosition.y, distance: 0 }];
  const visited = new Set([`${userPosition.x},${userPosition.y}`]);
  effectLayers[0].push();

  while (queue.length > 0) {
    const current = queue.shift();
    if (current.distance >= range) continue;

    const directions = [
      { dx: 1, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: 0, dy: -1 },
    ];

    for (const { dx, dy } of directions) {
      const x = current.x + dx;
      const y = current.y + dy;
      const key = `${x},${y}`;
      if (
        x < 0 ||
        x >= ports.world.dungeonSize ||
        y < 0 ||
        y >= ports.world.dungeonSize ||
        visited.has(key)
      ) {
        continue;
      }
      if (!call(ports.effects.checkLineOfSight, [userPosition.x, userPosition.y, x, y, range + 1])) continue;

      visited.add(key);
      const distance = current.distance + 1;
      effectLayers[distance].push({ x, y });
      queue.push({ x, y, distance });

      const cell = ports.world.dungeon[y][x];
      if (cell && cell.环境 === ports.data.water) {
        cell.环境 = ports.data.ice;
        const iceBlock = ports.types.createItem({
          名称: '薄冰',
          图标: '🧊',
          类型: '地形',
          能否拾起: false,
          阻碍怪物: false,
          是否正常物品: false,
          数据: { 倒计时: 3, 爆炸时间: 3 },
        });
        setIceBlockCallbacks(iceBlock, ports);
      } else if (cell && cell.环境 === ports.data.bloodWater) {
        cell.环境 = ports.data.bloodIce;
      }

      if (
        cell?.关联物品 instanceof ports.types.getAltarType() &&
        cell.关联物品.自定义数据.get('激活条件') === '冰霜封印' &&
        !cell.关联物品.自定义数据.get('已激活')
      ) {
        const altar = cell.关联物品;
        const activate = ports.effects.getEntityMethod
          ? ports.effects.getEntityMethod(altar, '激活')
          : altar.激活;
        invokeWeaponMethod(ports.scope, altar, activate, [actor]);
      }

      if (cell?.关联怪物 instanceof ports.types.getMonsterType() && cell.关联怪物.当前生命值 > 0) {
        const monster = cell.关联怪物;
        if (!canWeaponAttackTarget(ports.scope, monster)) continue;
        if (!hitMonsters.has(monster)) {
          hitMonsters.add(monster);
          const health = monster.当前生命值;
          const receiveDamage = selectWeaponTargetDamage(ports.scope, monster);
          invokeWeaponMethod(ports.scope, monster, receiveDamage, [
            readWeaponStat(ports.scope, item, 'getWeaponAttackPower', '攻击力'),
            '玩家',
          ]);
          const dealt = health - monster.当前生命值;
          if (dealt > 0) effectiveDamage += dealt;

          if (monster.当前生命值 > 0 && call(ports.effects.random, []) < item.自定义数据.get('冻结几率')) {
            ports.types.createStatusEffect(
              '冻结',
              '#2196F3',
              '冻',
              item.自定义数据.get('冻结回合'),
              null,
              null,
              monster,
            );
            call(ports.effects.addLog, [`${monster.类型} 被冰霜法杖冻结了！`, '警告']);
          }
        }
      } else if (cell.关联物品 instanceof ports.types.getBombType()) {
        if (!cell.关联物品.能否拾起) {
          cell.关联物品.自定义数据.set('倒计时', cell.关联物品.自定义数据.get('爆炸时间'));
          cell.关联物品.能否拾起 = true;
          ports.world.timers = ports.world.timers.filter(
            (timer) => timer.x !== cell.关联物品.x || timer.y !== cell.关联物品.y,
          );
          cell.关联物品.x = null;
          cell.关联物品.y = null;
          call(ports.effects.addLog, ['炸弹已被熄灭！', '信息']);
        }
      } else if (cell.关联物品 instanceof ports.types.getFireType()) {
        cell.关联物品 = null;
        if (cell.类型 === ports.data.itemCellType) cell.类型 = null;
        cell.颜色索引 = ports.data.colorTableLength;
      }
    }
  }

  effectLayers.forEach((cells, layer) => {
    if (cells.length > 0) {
      ports.effects.setTimeout(() => call(ports.effects.planCellEffects, [cells, 'ADD8E6', 0]), layer * 80);
    }
  });

  settleWeaponUse(
    item,
    () => ports.effects.getDestroyItem(actor),
    () => ports.effects.getNotify(actor),
    actor,
    weaponSettlementOptions(ports.scope, item, { check: () => ports.scope?.check() }),
  );

  if (hitMonsters.size > 0) {
    call(ports.effects.notify, [
      `${item.名称} 释放了冰霜！击中 ${hitMonsters.size} 个目标，共造成 ${effectiveDamage.toFixed(1)} 点伤害！`,
      '成功',
    ]);
    if (effectiveDamage > 0) ports.effects.triggerEnchantments(actor, item, Array.from(hitMonsters));
  } else {
    call(ports.effects.notify, [`${item.名称} 释放了冰霜！`, '信息']);
  }
  call(ports.effects.render, []);
  call(ports.effects.refreshEquipment, []);
  return ports.scope ? true : effectiveDamage;
}

export function findLightningChainTarget(item, currentMonster, hitMonsters, ports) {
  const rawRange = item.自定义数据.get('弹射范围');
  const range = ports.boundRange ? ports.boundRange(rawRange) : rawRange;
  let nearest = null;
  let nearestPath = null;
  let shortestDistance = Infinity;

  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      if (dx === 0 && dy === 0) continue;
      const x = currentMonster.x + dx;
      const y = currentMonster.y + dy;
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;

      const candidate = ports.world.dungeon[y][x]?.关联怪物;
      if (
        !candidate ||
        candidate.当前生命值 <= 0 ||
        hitMonsters.has(candidate) ||
        candidate.状态 !== ports.data.activeMonsterState
      ) {
        continue;
      }
      if (!canWeaponAttackTarget(ports.scope, candidate)) continue;

      const path = call(ports.effects.findPath, [currentMonster.x, currentMonster.y, x, y, range, true]);
      if (path && path.length > 1 && path.length <= range + 1) {
        const distance = path.length - 1;
        if (distance < shortestDistance) {
          shortestDistance = distance;
          nearest = candidate;
          nearestPath = path.slice(1);
        }
      }
    }
  }
  return nearest ? { 目标: nearest, 路径: nearestPath } : null;
}

export function electrifyLightningChainWater(actor, item, centerX, centerY, damage, ports) {
  assertActor(actor, ports, item);
  const radius = 2;
  const wetCells = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = centerX + dx;
      const y = centerY + dy;
      const environment = ports.world.dungeon[y]?.[x]?.环境;
      if (environment === ports.data.water || environment === ports.data.bloodWater) wetCells.push({ x, y });
    }
  }

  if (wetCells.length > 0) {
    call(ports.effects.planCellEffects, [wetCells, 'FFFF00']);
    wetCells.forEach((position) => {
      const cell = ports.world.dungeon[position.y]?.[position.x];
      if (
        cell?.关联怪物 &&
        cell.关联怪物.当前生命值 > 0 &&
        canWeaponAttackTarget(ports.scope, cell.关联怪物)
      ) {
        const monster = cell.关联怪物;
        invokeWeaponMethod(ports.scope, monster, selectWeaponTargetDamage(ports.scope, monster), [
          damage * 0.8,
          '电击',
        ]);
      }
      const victim = ports.effects.getActorAtCell(actor, position.x, position.y);
      if (victim && victim.position.x === position.x && victim.position.y === position.y) {
        ports.effects.damageActor(actor, victim, damage * 0.8, '电击');
      }
    });
    call(ports.effects.addLog, ['电流在水中蔓延开来！', '警告']);
  }
}

function invokeLightningWaterHelper(actor, item, x, y, damage, ports) {
  const method = item.电击水面;
  if (ports.effects.isBuiltInLightningWaterHelper(item, method)) {
    return invokeWeaponMethod(ports.scope, item, method, [x, y, damage, actor]);
  }
  return invokeWeaponMethod(ports.scope, item, method, [x, y, damage]);
}

export function useLightningChainWand(actor, item, targets, paths, userPosition, ports) {
  assertActor(actor, ports, item);
  if (item.堆叠数量 <= 0 || item.自定义数据.get('冷却剩余') > 0) return 0;
  if (!targets?.length) return 0;
  const initialTarget = targets[0];
  if (!initialTarget || initialTarget.当前生命值 <= 0) return 0;
  if (!canWeaponAttackTarget(ports.scope, initialTarget)) return 0;

  let effectiveDamage = 0;
  const hitMonsters = new Set([initialTarget]);
  let currentTarget = initialTarget;
  let damage = readWeaponStat(ports.scope, item, 'getWeaponAttackPower', '攻击力');
  const bouncePaths = [];

  const attackPath = call(ports.effects.getStraightPath, [
    userPosition.x,
    userPosition.y,
    initialTarget.x,
    initialTarget.y,
  ]);
  attackPath.shift();
  call(ports.effects.planCellEffects, [attackPath, '00FFFF']);

  const initialHealth = initialTarget.当前生命值;
  invokeWeaponMethod(ports.scope, initialTarget, selectWeaponTargetDamage(ports.scope, initialTarget), [
    damage,
    '玩家',
  ]);
  const initialDamage = initialHealth - initialTarget.当前生命值;
  if (initialDamage > 0) effectiveDamage += initialDamage;
  const initialEnvironment = ports.world.dungeon[initialTarget.y]?.[initialTarget.x]?.环境;
  if (initialEnvironment === ports.data.water || initialEnvironment === ports.data.bloodWater) {
    invokeLightningWaterHelper(actor, item, initialTarget.x, initialTarget.y, damage, ports);
  }

  let remainingBounces = item.自定义数据.get('最大弹射次数');
  if (ports.boundBounces) remainingBounces = ports.boundBounces(remainingBounces);
  while (remainingBounces > 0 && currentTarget.当前生命值 > 0) {
    const nextTargetInfo = invokeWeaponMethod(
      ports.scope,
      item,
      selectWeaponMethod(ports.scope, item, '寻找下一个弹射目标'),
      [currentTarget, hitMonsters],
    );
    if (!nextTargetInfo) break;
    const { 目标: nextTarget, 路径: path } = nextTargetInfo;
    if (!canWeaponAttackTarget(ports.scope, nextTarget)) break;

    damage *= item.自定义数据.get('伤害衰减系数');
    if (damage < 1) break;
    bouncePaths.push(path);

    const health = nextTarget.当前生命值;
    invokeWeaponMethod(ports.scope, nextTarget, selectWeaponTargetDamage(ports.scope, nextTarget), [
      Math.round(damage),
      '玩家',
    ]);
    const dealt = health - nextTarget.当前生命值;
    if (dealt > 0) effectiveDamage += dealt;
    hitMonsters.add(nextTarget);
    currentTarget = nextTarget;

    const environment = ports.world.dungeon[nextTarget.y]?.[nextTarget.x]?.环境;
    if (environment === ports.data.water || environment === ports.data.bloodWater) {
      invokeLightningWaterHelper(actor, item, nextTarget.x, nextTarget.y, damage, ports);
    }
    remainingBounces--;
  }

  bouncePaths.forEach((path, index) => {
    ports.effects.setTimeout(() => call(ports.effects.planCellEffects, [path, 'FFFF00']), 100 + index * 100);
  });

  settleWeaponUse(
    item,
    () => ports.effects.getDestroyItem(actor),
    () => ports.effects.getNotify(actor),
    actor,
    weaponSettlementOptions(ports.scope, item, {
      check: () => ports.scope?.check(),
      durabilityCost:
        readWeaponStat(ports.scope, item, 'getWeaponDurabilityCost', '耐久消耗') *
        (hitMonsters.size > 1 ? 1.5 : 1),
    }),
  );

  if (hitMonsters.size > 0) {
    call(ports.effects.notify, [
      `${item.名称} 攻击了 ${hitMonsters.size} 个目标，共造成 ${effectiveDamage.toFixed(1)} 点伤害！`,
      '成功',
    ]);
    if (effectiveDamage > 0) ports.effects.triggerEnchantments(actor, item, Array.from(hitMonsters));
  }
  call(ports.effects.refreshEquipment, []);
  return ports.scope ? true : effectiveDamage;
}

export function conductThunderWandLightning(item, startX, startY, damage, processed, ports) {
  const queue = [{ x: startX, y: startY }];
  const affectedCells = [];
  processed.add(`${startX},${startY}`);

  while (queue.length > 0) {
    const current = queue.shift();
    affectedCells.push(current);
    const cell = ports.world.dungeon[current.y][current.x];
    if (cell.关联怪物 && canWeaponAttackTarget(ports.scope, cell.关联怪物)) {
      const monster = cell.关联怪物;
      invokeWeaponMethod(ports.scope, monster, selectWeaponTargetDamage(ports.scope, monster), [
        damage,
        '感电',
      ]);
    }

    const directions = [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ];
    for (const [dx, dy] of directions) {
      const x = current.x + dx;
      const y = current.y + dy;
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;
      const key = `${x},${y}`;
      const neighbor = ports.world.dungeon[y][x];
      if (
        !processed.has(key) &&
        (neighbor.环境 === ports.data.water || neighbor.环境 === ports.data.bloodWater)
      ) {
        processed.add(key);
        queue.push({ x, y });
      }
    }
  }
  call(ports.effects.planCellEffects, [affectedCells, '00FFFF', 0]);
}

/** v1535: this.传导雷电(x, y, 伤害, 已处理水域格子). The built-in method also takes the ports. */
function invokeThunderConductionHelper(actor, item, x, y, damage, processed, ports) {
  const method = item.传导雷电;
  if (ports.effects.isBuiltInThunderConductionHelper(item, method)) {
    return invokeWeaponMethod(ports.scope, item, method, [x, y, damage, processed, ports]);
  }
  return invokeWeaponMethod(ports.scope, item, method, [x, y, damage, processed]);
}

export function useThunderWand(actor, item, targets, paths, userPosition, ports) {
  assertActor(actor, ports, item);
  if (item.自定义数据.get('冷却剩余') > 0) {
    call(ports.effects.notify, ['法杖正在积蓄电荷！', '警告']);
    return false;
  }

  const energyCost = item.自定义数据.get('能量消耗');
  if (
    ports.scope &&
    (!Number.isFinite(energyCost) ||
      energyCost < 0 ||
      !Number.isFinite(item.自定义数据.get('雷击伤害')) ||
      item.自定义数据.get('雷击伤害') < 0)
  )
    return false;
  if (!ports.effects.spendEnergy(actor, energyCost)) {
    call(ports.effects.notify, ['能量不足！', '错误']);
    return false;
  }

  if (userPosition === actor.position) {
    const hasCopperEquipment = ports.effects
      .getActiveEquipment(actor)
      .filter((equipment) => equipment != null)
      .some((equipment) => equipment.材质 === ports.data.copperMaterial);
    if (hasCopperEquipment && call(ports.effects.random, []) < 0.1) {
      const damage = item.自定义数据.get('雷击伤害');
      ports.effects.damageActor(actor, actor, Math.floor(damage * 0.5), '雷电反噬');
      call(ports.effects.notify, ['身上的铜装备引来了雷电！', '错误']);
      call(ports.effects.planCellEffects, [[{ x: userPosition.x, y: userPosition.y }], 'FFFF00', 0]);
      ports.types.createPlayerStatusEffect(
        actor,
        '火焰',
        ports.data.effectColors[ports.data.effectNames.火焰],
        '火',
        1,
        null,
        null,
        1,
      );
    }
  }

  const range = readWeaponStat(ports.scope, item, 'getFinalWeaponAttackRange', '最终攻击范围');
  const damage = item.自定义数据.get('雷击伤害');
  const candidates = [];
  const processedWaterCells = new Set();

  for (let dy = -range; dy <= range; dy++) {
    for (let dx = -range; dx <= range; dx++) {
      const x = userPosition.x + dx;
      const y = userPosition.y + dy;
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;
      const cell = ports.world.dungeon[y][x];
      if (
        cell?.关联怪物 &&
        cell.关联怪物.状态 === ports.data.activeMonsterState &&
        cell.关联怪物.当前生命值 > 0
      ) {
        if (
          canWeaponAttackTarget(ports.scope, cell.关联怪物) &&
          call(ports.effects.checkLineOfSight, [userPosition.x, userPosition.y, x, y, range])
        ) {
          candidates.push(cell.关联怪物);
        }
      } else if (cell.环境 === ports.data.water || cell.环境 === ports.data.bloodWater) {
        if (!processedWaterCells.has(`${x},${y}`)) {
          invokeThunderConductionHelper(actor, item, x, y, damage, processedWaterCells, ports);
        }
      }
    }
  }

  candidates.forEach((monster) => {
    const centerX = monster.x;
    const centerY = monster.y;
    const blastArea = [
      { x: centerX, y: centerY },
      { x: centerX + 1, y: centerY },
      { x: centerX, y: centerY + 1 },
      { x: centerX + 1, y: centerY + 1 },
    ];
    call(ports.effects.planCellEffects, [blastArea, 'FFFF00', 0]);

    blastArea.forEach((position) => {
      if (
        position.x < 0 ||
        position.x >= ports.world.dungeonSize ||
        position.y < 0 ||
        position.y >= ports.world.dungeonSize
      ) {
        return;
      }
      const cell = ports.world.dungeon[position.y][position.x];
      if (cell.关联物品 instanceof ports.types.getFireType()) return;
      if (cell.关联怪物 && canWeaponAttackTarget(ports.scope, cell.关联怪物)) {
        const monster = cell.关联怪物;
        invokeWeaponMethod(ports.scope, monster, selectWeaponTargetDamage(ports.scope, monster), [
          damage,
          '雷电',
        ]);
        if (!ports.scope || monster.当前生命值 > 0)
          ports.types.createStatusEffect(
            '火焰',
            ports.data.effectColors[ports.data.effectNames.火焰],
            '火',
            3,
            null,
            null,
            ports.scope ? monster : cell.关联怪物,
            3,
          );
      }
      if (position.x === actor.position.x && position.y === actor.position.y) return;
      if (call(ports.effects.isPositionAvailable, [position.x, position.y, true])) {
        ports.effects.placeItem(ports.types.createFireItem({ 强化: item.强化 }), position.x, position.y);
      }
    });
  });

  settleWeaponUse(
    item,
    () => ports.effects.getDestroyItem(actor),
    undefined,
    actor,
    weaponSettlementOptions(ports.scope, item, { check: () => ports.scope?.check() }),
  );
  call(ports.effects.refreshEquipment, []);
  return true;
}
