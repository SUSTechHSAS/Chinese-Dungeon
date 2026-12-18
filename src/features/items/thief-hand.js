import { readWeaponStat } from '../combat/weapon-stats.js';

function invoke(ports, actor, name, args = []) {
  ports.scope?.check();
  const method = ports.effects[name](actor);
  ports.scope?.check();
  const result = Reflect.apply(method, undefined, args);
  ports.scope?.check();
  return result;
}

function check(scope, actor) {
  if (!actor || scope.actor !== actor) throw new TypeError('Thief hand requires its explicit weapon actor');
  scope.check();
}

function notify(ports, actor, message, kind) {
  return invoke(ports, actor, 'getNotify', [message, kind]);
}

function log(ports, actor, message, kind) {
  return invoke(ports, actor, 'getLog', [message, kind]);
}

function random(ports, actor) {
  return invoke(ports, actor, 'getRandom');
}

export function findThiefHandTarget(actor, weapon, ports) {
  if (!actor) throw new TypeError('Thief hand target selection requires an explicit actor');
  let nearest = null;
  let minimumDistance = Infinity;
  const range = readWeaponStat(ports.scope, weapon, 'getFinalWeaponAttackRange', '最终攻击范围');

  for (let dy = -range; dy <= range; dy++) {
    for (let dx = -range; dx <= range; dx++) {
      const x = actor.position.x + dx;
      const y = actor.position.y + dy;
      if (x < 0 || x >= ports.world.getSize(actor) || y < 0 || y >= ports.world.getSize(actor)) continue;

      const distance = Math.abs(dx) + Math.abs(dy);
      if (distance < minimumDistance) {
        const cell = ports.world.getCell(actor, y, x);
        const candidate = cell?.关联怪物 || cell?.关联物品;
        if (
          candidate &&
          (candidate instanceof ports.types.monster ||
            candidate instanceof ports.types.merchant ||
            candidate instanceof ports.types.gambler) &&
          (!ports.canStealTarget || ports.canStealTarget(candidate)) &&
          ports.world.quickLine(actor, actor.position.x, actor.position.y, x, y, range)
        ) {
          minimumDistance = distance;
          nearest = candidate;
        }
      }
    }
  }
  return nearest;
}

function collect(ports, actor, item) {
  return invoke(ports, actor, 'getCollectItem', [item, true]);
}

function planCellEffect(ports, actor, cells, color, duration) {
  const args = duration === undefined ? [cells, color] : [cells, color, duration];
  return invoke(ports, actor, 'getPlanCellEffects', args);
}

function handleGambler(actor, weapon, gambler, ports, scope) {
  const successChance = 0.3 + (weapon.强化 ? 0.2 : 0);
  if (random(ports, actor) < successChance) {
    const { items } = invoke(ports, actor, 'getItemDefinitions');
    const candidates = items.filter((entry) => {
      try {
        const item = invoke(ports, actor, 'getCreateItem', [entry.类, {}]);
        return item.是否正常物品 && entry.最小层 <= ports.world.getCurrentFloor(actor) + 2;
      } catch {
        return false;
      }
    });

    if (candidates.length > 0) {
      const selected = candidates[Math.floor(random(ports, actor) * candidates.length)];
      const item = invoke(ports, actor, 'getCreateItem', [selected.类, { 强化: random(ports, actor) < 0.2 }]);
      scope.check();
      if (collect(ports, actor, item)) {
        scope.check();
        const name = item.获取名称();
        scope.check();
        notify(ports, actor, `出千成功！偷到了 ${name}`, '成功');
        scope.check();
        log(ports, actor, `你从赌徒手中偷到了 ${name}！`, '成功');
        scope.check();
        planCellEffect(ports, actor, [{ x: gambler.x, y: gambler.y }], 'FFD700');
      } else {
        scope.check();
        notify(ports, actor, '偷到了东西，但背包已满，掉在了地上！', '警告');
        scope.check();
        invoke(ports, actor, 'getPlaceItem', [item, actor.position.x, actor.position.y]);
      }
    }
    return;
  }

  notify(ports, actor, '出千被抓！赌徒抢走了你的东西！', '错误');
  scope.check();
  planCellEffect(ports, actor, [{ x: actor.position.x, y: actor.position.y }], 'FF0000');
  scope.check();
  const stealable = [...actor.inventory.values()].filter(
    (item) => !item.是否隐藏 && item !== weapon && item.类型 !== '金币',
  );

  if (stealable.length > 0) {
    const stolen = stealable[Math.floor(random(ports, actor) * stealable.length)];
    if (stolen.已装备) invoke(ports, actor, 'getUnequipItem', [stolen]);
    scope.check();
    actor.inventory.delete(stolen.唯一标识);
    scope.check();
    ports.effects.releaseStolenItem?.(actor, stolen);
    scope.check();
    invoke(ports, actor, 'getRefreshInventory');
    scope.check();
    invoke(ports, actor, 'getRefreshEquipment');
    scope.check();
    log(ports, actor, `赌徒抢走了你的 ${stolen.获取名称()} 作为惩罚！`, '错误');
    return;
  }

  const gold = [...actor.inventory.values()].find((item) => item instanceof ports.types.gold);
  if (gold && gold.堆叠数量 > 0) {
    const stolenGold = Math.ceil(gold.堆叠数量 / 2);
    gold.堆叠数量 -= stolenGold;
    if (gold.堆叠数量 <= 0) actor.inventory.delete(gold.唯一标识);
    scope.check();
    invoke(ports, actor, 'getRefreshInventory');
    scope.check();
    log(ports, actor, `赌徒抢走了你 ${stolenGold} 枚金币作为惩罚！`, '错误');
    return;
  }

  invoke(ports, actor, 'getDamagePlayer', [20, '赌徒的愤怒', actor]);
  scope.check();
  log(ports, actor, '你身无长物，被赌徒暴揍了一顿！', '错误');
}

function retrieveThiefLoot(actor, thief, ports, scope) {
  let recovered = 0;
  if (thief.偷到的武器列表 && thief.偷到的武器列表.length > 0) {
    for (let index = thief.偷到的武器列表.length - 1; index >= 0; index--) {
      const item = thief.偷到的武器列表[index];
      if (collect(ports, actor, item)) {
        scope.check();
        notify(ports, actor, `追回了 ${item.获取名称()}！`, '成功');
        scope.check();
        thief.偷到的武器列表.splice(index, 1);
        recovered++;
      } else {
        scope.check();
        notify(ports, actor, `发现被盗的 ${item.获取名称()}，但背包已满！`, '警告');
      }
    }
  }
  if (thief.偷到的金币 > 0) {
    const gold = invoke(ports, actor, 'getCreateItem', [ports.types.gold, { 数量: thief.偷到的金币 }]);
    if (collect(ports, actor, gold)) {
      scope.check();
      notify(ports, actor, `追回了 ${thief.偷到的金币} 金币！`, '成功');
      thief.偷到的金币 = 0;
      recovered++;
    }
  }
  if (recovered > 0) {
    log(ports, actor, `神偷手从 ${thief.类型} 身上夺回了 ${recovered} 件财物！`, '成功');
    scope.check();
    planCellEffect(ports, actor, [{ x: thief.x, y: thief.y }], 'FFD700');
  }
}

function handleMonster(actor, weapon, monster, ports, scope) {
  const excludedTypes = [
    ports.types.archmage,
    ports.types.minotaur,
    ports.types.tombstone,
    ports.types.throneGuardian,
    ports.types.royalGuard,
    ports.types.resurrectedMonster,
    ports.types.giant,
    ports.types.trackingWindMissile,
    ports.types.centipedePart,
    ports.types.centipede,
  ];
  if (!monster || excludedTypes.some((Type) => monster instanceof Type)) {
    notify(ports, actor, '目标似乎无法被选中...', '信息');
    return;
  }
  if (!monster.掉落物 || monster.掉落物.length === 0) {
    notify(ports, actor, `${monster.类型} 身上空空如也！`, '信息');
    return;
  }

  if (weapon.强化 && monster instanceof ports.types.thief) retrieveThiefLoot(actor, monster, ports, scope);
  if (monster instanceof ports.types.thief && !weapon.强化) {
    notify(ports, actor, '同行是冤家！盗贼看穿了你的手法！', '警告');
    monster.仇恨 = actor.position;
    return;
  }

  if (random(ports, actor) < weapon.自定义数据.get('怪物偷窃成功率')) {
    const stolen = invoke(ports, actor, 'getCloneItem', [monster.掉落物]);
    if (collect(ports, actor, stolen)) {
      scope.check();
      notify(ports, actor, `成功偷取了 ${stolen.获取名称()}！`, '成功');
      scope.check();

      const oldHealth = monster.当前生命值;
      const oldX = monster.x;
      const oldY = monster.y;
      const oldRoom = monster.房间ID;
      monster.掉落概率 = 0;
      Reflect.apply(ports.effects.getMonsterDamage(actor, monster), monster, [999, '偷窃']);
      scope.check();
      const replacement = invoke(ports, actor, 'getCreateMonster', [
        { x: oldX, y: oldY, 房间ID: oldRoom, 当前生命值: oldHealth, 状态: ports.data.activeMonsterState },
      ]);
      invoke(ports, actor, 'getPlaceMonster', [replacement, oldX, oldY]);
      scope.check();
      log(ports, actor, `${monster.类型} 的宝物被夺走，变得普通了！`, '警告');
    } else {
      notify(ports, actor, '偷到了东西，但背包满了！', '错误');
    }
  } else {
    notify(ports, actor, '失手了！被怪物发现了！', '警告');
    monster.仇恨 = actor.position;
  }
}

function punishMerchant(actor, ports, scope) {
  const duration = 5;
  const intensity = 5;
  planCellEffect(ports, actor, [{ x: actor.position.x, y: actor.position.y }], 'FFFF00', 50);
  scope.check();
  invoke(ports, actor, 'getDamagePlayer', [50, '神秘商人', actor]);
  scope.check();
  const Status = ports.types.statusEffect(actor);
  scope.check();
  Reflect.construct(Status, [
    '火焰',
    ports.data.getFireColor(actor),
    ports.data.getFireIcon(actor),
    duration,
    null,
    null,
    null,
    intensity,
  ]);
  scope.check();
  log(ports, actor, '你被闪电点燃了！', '错误');
  scope.check();
  if (ports.world.isPositionAvailable(actor, actor.position.x, actor.position.y, false)) {
    scope.check();
    const fire = invoke(ports, actor, 'getCreateFireItem', [{ 强化: true }]);
    scope.check();
    invoke(ports, actor, 'getPlaceItem', [fire, actor.position.x, actor.position.y]);
  }
}

function handleMerchant(actor, weapon, merchant, ports, scope) {
  const stock = merchant.自定义数据.get('库存');
  if (!stock || stock.length === 0) {
    notify(ports, actor, '这个商人已经没货了！', '信息');
    return;
  }

  if (random(ports, actor) < weapon.自定义数据.get('商人偷窃成功率')) {
    const index = Math.floor(random(ports, actor) * stock.length);
    const template = stock.splice(index, 1)[0];
    const stolen = invoke(ports, actor, 'getCloneItem', [template]);
    if (collect(ports, actor, stolen)) {
      scope.check();
      notify(ports, actor, `成功从商人那里偷到了 ${stolen.获取名称()}！`, '成功');
      if (stock.length === 0) ports.world.removeMerchant(actor, merchant, '心满意足地');
    } else {
      notify(ports, actor, '偷到了东西，但背包满了！', '错误');
      stock.push(template);
    }
    return;
  }

  notify(ports, actor, '失手了！商人愤怒地召唤了神罚！', '错误');
  scope.check();
  punishMerchant(actor, ports, scope);
  ports.world.removeMerchant(actor, merchant, '愤怒地');
}

export function useThiefHand(scope, actor, weapon, ports) {
  check(scope, actor);
  if (ports.scope?.isRetired?.()) return false;
  if (weapon.自定义数据.get('冷却剩余') > 0) {
    notify(ports, actor, '手臂还在发麻，等会再偷！', '警告');
    scope.check();
    return !ports.scope;
  }
  if (ports.canStart && !ports.canStart()) return false;
  if (!invoke(ports, actor, 'getSpendEnergy', [weapon.自定义数据.get('能量消耗')])) {
    scope.check();
    notify(ports, actor, '能量不足，无法施展妙手！', '错误');
    return !ports.scope;
  }

  const target = findThiefHandTarget(actor, weapon, ports);
  scope.check();
  if (!target) {
    notify(ports, actor, '附近没有可以下手的东西...', '信息');
    scope.check();
    const cost = weapon.自定义数据.get('能量消耗');
    const maximum = ports.resources.getInitialEnergy(actor);
    actor.attributes.当前能量值 = Math.min(100, actor.attributes.当前能量值 + (cost / maximum) * 100);
    return !ports.scope;
  }

  weapon.自定义数据.set('耐久', weapon.自定义数据.get('耐久') - 1);
  scope.check();
  const exhausted = weapon.自定义数据.get('耐久') <= 0;
  weapon.自定义数据.set(
    '冷却剩余',
    readWeaponStat(ports.scope, weapon, 'getFinalWeaponCooldown', '最终冷却回合'),
  );
  scope.check();
  invoke(ports, actor, 'getRefreshEquipment');
  scope.check();

  try {
    if (target instanceof ports.types.merchant) handleMerchant(actor, weapon, target, ports, scope);
    else if (target instanceof ports.types.gambler) handleGambler(actor, weapon, target, ports, scope);
    else if (target instanceof ports.types.monster) handleMonster(actor, weapon, target, ports, scope);
    return true;
  } finally {
    // Native safe-destroy clears this Map and ID. Complete the paid theft before deleting the
    // chance/cooldown data it still needs, including the last-durability merchant/monster branch.
    if (exhausted) {
      scope.check();
      const id = weapon.唯一标识;
      invoke(ports, actor, 'getDestroyItem', [id, true]);
      scope.check();
      notify(ports, actor, `${weapon.名称} 已损坏！`, '警告');
    }
  }
}
