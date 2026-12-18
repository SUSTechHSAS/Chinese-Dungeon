/**
 * Altar rules shared by the base altar and its three reward variants.
 * The entity modules only retain registration, saved fields and these thin
 * actor-first entry points; all player/world effects arrive through ports.
 */
function assertActor(actor, ports) {
  if (!actor || typeof ports?.assertActor !== 'function')
    throw new TypeError('Altar operation requires an explicit actor');
  ports.assertActor(actor);
}

function notify(actor, ports, ...args) {
  return ports.effects.notify(actor, ...args);
}

function activateWithActor(actor, altar, ports) {
  return activateAltar(actor, altar, ports);
}

/** Constructor-time condition selection has no player actor and is world-local. */
export function initializeAltar(item, configuration, ports) {
  if (item.自定义数据.get('激活条件')) return;

  const conditions = [
    { 类型: '献祭生命', 权重: 25 },
    { 类型: '火焰净化', 权重: 15 },
    {
      类型: '力量考验',
      权重: 20,
      需求伤害: 50 + Math.floor(ports.random.call(void 0) * 21),
    },
    { 类型: '爆炸冲击', 权重: 15 },
    { 类型: '物品献祭', 权重: 15 },
    {
      类型: '能量灌注',
      权重: 10,
      能量消耗: 80 + Math.floor(ports.random.call(void 0) * 21),
    },
    { 类型: '冰霜封印', 权重: 10 },
  ];
  const selected = ports.randomWeighted.call(void 0, conditions);
  item.自定义数据.set('激活条件', selected.类型);
  if (selected.需求伤害) {
    item.自定义数据.set('需求伤害', selected.需求伤害);
    item.自定义数据.set('当前承受伤害', 0);
  }
  if (selected.能量消耗) item.自定义数据.set('能量消耗', selected.能量消耗);
}

/** Item-altars choose their stock after the base condition has been initialized. */
export function initializeItemAltarStock(item, configuration, ports) {
  if (item.自定义数据.get('已激活') || item.自定义数据.get('库存')?.length > 0) return;
  if (configuration?.库存物品) return;

  let selected = false;
  let attempts = 0;
  while (!selected && attempts < 100) {
    selected = generateItemAltarStock(item, ports);
    attempts++;
  }
}

export function generateItemAltarStock(item, ports) {
  item.自定义数据.set('库存', []);
  const pool = Object.values(ports.world.getItemPool() ?? {}).flat();
  const mysteryMerchant = ports.types.getMysteryMerchant();
  const candidates = pool.filter((itemConfig) => {
    const Temporary = itemConfig?.类;
    if (typeof Temporary !== 'function') return false;
    const temporary = new Temporary({ 库存物品: true });
    return (
      temporary.是否正常物品 &&
      temporary.类型 !== '祭坛' &&
      temporary.类型 !== '工具' &&
      !(typeof mysteryMerchant === 'function' && temporary instanceof mysteryMerchant)
    );
  });
  if (candidates.length === 0) return false;

  const selected = candidates[Math.floor(ports.random.call(void 0) * candidates.length)];
  const reward = new selected.类({ 强化: true, 已解锁: true });
  if (
    reward.是否正常物品 &&
    !(typeof mysteryMerchant === 'function' && reward instanceof mysteryMerchant) &&
    reward.类型 !== '祭坛' &&
    reward.类型 !== '工具'
  ) {
    item.自定义数据.get('库存').push(reward);
    return true;
  }
  return false;
}

export function getAltarInteractionPrompt(item) {
  const condition = item.自定义数据.get('激活条件');
  let prompt = '一个古老的祭坛，上面刻着奇怪的符号：';
  switch (condition) {
    case '献祭生命':
      prompt += '\n“以汝之血，换汝新生。”<br>提示：需要献祭大量生命';
      break;
    case '火焰净化':
      prompt += '\n“烈焰红火，洗褪尘埃。”<br>提示：需要用火焰灼烧';
      break;
    case '冰霜封印':
      prompt += '\n“寒冰凝结，封印之力。”<br>提示：需要用冰霜武器冲击';
      break;
    case '力量考验': {
      const required = item.自定义数据.get('需求伤害');
      const current = item.自定义数据.get('当前承受伤害') || 0;
      prompt += `\n“力量击破障碍，火力带来胜利。”<br>提示：需要对祭坛造成足够伤害 (${current}/${required})。`;
      break;
    }
    case '爆炸冲击':
      prompt += '\n“破碎带来重组，毁灭孕育机遇。”<br>提示：需要用剧烈的爆炸冲击';
      break;
    case '物品献祭':
      prompt += '\n“等价交换，世间真理。”<br>提示：需要扣除背包中的物品';
      break;
    case '能量灌注': {
      const cost = item.自定义数据.get('能量消耗');
      prompt += `\n“以意志之能量，闯浩瀚之云天。”<br>提示：需要灌注 ${cost} 点能量`;
      break;
    }
  }
  return prompt;
}

export function tryInteractAltar(actor, item, ports) {
  assertActor(actor, ports);
  if (item.自定义数据.get('已激活')) {
    notify(actor, ports, '这个祭坛的力量已经耗尽。', '信息');
    return false;
  }

  const prompt = getAltarInteractionPrompt(item);
  switch (item.自定义数据.get('激活条件')) {
    case '献祭生命':
    case '物品献祭':
    case '能量灌注':
      if (ports.effects.confirm(actor, prompt.replace(/<br>/g, '\n'))) activateWithActor(actor, item, ports);
      break;
    default:
      notify(actor, ports, prompt, '信息', true, 3000);
  }
  return false;
}

export function damageAltar(actor, item, damage, _source, ports) {
  assertActor(actor, ports);
  if (item.自定义数据.get('已激活')) return;
  if (item.自定义数据.get('激活条件') !== '力量考验') return;

  const current = (item.自定义数据.get('当前承受伤害') || 0) + damage;
  item.自定义数据.set('当前承受伤害', current);
  ports.effects.planCellEffect(actor, [{ x: item.x, y: item.y }], 'FFD700', 50);

  const required = item.自定义数据.get('需求伤害');
  if (current >= required) {
    activateWithActor(actor, item, ports);
  } else {
    notify(actor, ports, `祭坛吸收了你的力量... (${Math.floor(current)}/${required})`, '信息');
  }
}

export function activateAltar(actor, item, ports) {
  assertActor(actor, ports);
  if (item.自定义数据.get('已激活')) return false;

  const condition = item.自定义数据.get('激活条件');
  switch (condition) {
    case '献祭生命': {
      const health = actor.attributes.当前生命值;
      if (health > 75) {
        ports.effects.damageActor(actor, actor, 75, item.名称);
      } else {
        notify(actor, ports, '血量不足，无法献祭！', '错误');
        return false;
      }
      break;
    }
    case '物品献祭': {
      const candidates = [...actor.inventory.values()].filter(
        (candidate) =>
          candidate.是否正常物品 &&
          !candidate.是否隐藏 &&
          candidate.类型 !== '钥匙' &&
          candidate.类型 !== '金币',
      );
      if (candidates.length === 0) {
        notify(actor, ports, '背包中没有可献祭的物品！', '错误');
        return false;
      }
      const sacrificed = candidates[Math.floor(ports.random.call(void 0) * candidates.length)];
      notify(actor, ports, `你献祭了 ${ports.effects.getItemName(actor, sacrificed)}...`, '信息');
      if (ports.effects.destroyItem(actor, sacrificed.唯一标识, true) === false) return false;
      break;
    }
    case '能量灌注':
      if (!ports.effects.spendEnergy(actor, item.自定义数据.get('能量消耗'))) {
        notify(actor, ports, '能量不足，无法激活祭坛！', '错误');
        return false;
      }
      break;
  }

  item.自定义数据.set('已激活', true);
  if (ports.trackReward === true) {
    item.自定义数据.set('奖励领取者', String(actor.id));
    item.自定义数据.set('奖励已领取', false);
  }
  item.图标 = '◎';
  item.颜色索引 = ports.data.colorTableLength;
  item.效果描述 = '祭坛的力量已经耗尽。';
  ports.effects.planCellEffect(actor, [{ x: item.x, y: item.y }], '00FF00', 0);
  notify(actor, ports, `${item.名称}被激活了！`, '成功');
  ports.effects.giveReward(actor, item);
  return true;
}

export function giveAltarReward(actor, item, ports) {
  assertActor(actor, ports);
  const data = item.自定义数据;
  const tracked = ports.trackReward === true;
  if (
    tracked &&
    (data.get('已激活') !== true ||
      data.get('奖励领取者') !== String(actor.id) ||
      data.get('奖励已领取') !== false)
  )
    return false;
  const complete = () => {
    if (tracked) data.set('奖励已领取', true);
    return true;
  };
  const itemAltar = ports.types.getItemAltar();
  if (typeof itemAltar === 'function' && item instanceof itemAltar) {
    const stock = data.get('库存');
    if (stock.length > 0) {
      const reward = stock.shift();
      if (ports.effects.collectItem(actor, reward, false)) {
        complete();
        notify(actor, ports, '你从祭坛获得了奖励！', '成功');
      } else {
        stock.unshift(reward);
        notify(actor, ports, '背包已满，奖励无法领取！', '错误');
        return false;
      }
    } else {
      complete();
      notify(actor, ports, '祭坛中空空如也...', '信息');
    }
    return true;
  }

  const durabilityAltar = ports.types.getDurabilityAltar();
  if (typeof durabilityAltar === 'function' && item instanceof durabilityAltar) {
    let repaired = false;
    const commit = ports.effects.commitDurability;
    const activeEquipment = ports.effects.getActiveEquipment(actor).filter((equipment) => equipment != null);
    for (const equipment of activeEquipment) {
      const equipmentData = equipment.自定义数据;
      const maximum = equipmentData.get('原耐久');
      if (!maximum) continue;
      if (commit !== undefined) {
        const before = equipmentData.get('耐久');
        if (
          typeof commit !== 'function' ||
          Reflect.apply(commit, ports.effects, [actor, equipment, before, maximum]) !== true ||
          equipment.自定义数据 !== equipmentData ||
          Map.prototype.get.call(equipmentData, '耐久') !== maximum
        )
          return false;
      } else equipmentData.set('耐久', maximum);
      repaired = true;
    }
    complete();
    if (repaired) {
      notify(actor, ports, '所有装备的耐久都已完全恢复！', '成功');
      ports.effects.refreshEquipment(actor);
    } else notify(actor, ports, '你没有需要修复的装备。', '信息');
    return true;
  }

  const capacityAltar = ports.types.getCapacityAltar();
  if (typeof capacityAltar === 'function' && item instanceof capacityAltar) {
    const maximum = item.自定义数据.get('最大扩展至');
    if (actor.inventoryCapacity >= maximum) {
      complete();
      notify(actor, ports, '你的背包已经足够大了，无法再扩展。', '信息');
      return true;
    }
    const capacity = Math.min(maximum, actor.inventoryCapacity + item.自定义数据.get('扩容量'));
    ports.effects.setInventoryCapacity(actor, capacity);
    complete();
    ports.effects.refreshInventory(actor);
    notify(actor, ports, `背包容量已扩展至 ${actor.inventoryCapacity}！`, '成功');
    return true;
  }
  return false;
}
