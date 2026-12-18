function buildBuffPool(item, ports) {
  const buff = ports.data.fusionBuffType;
  const common = [buff.耐久加成, buff.耐久倍率];
  const weapon = [
    buff.攻击加成,
    buff.攻击倍率,
    buff.冷却缩减,
    buff.冷却倍率,
    buff.范围加成,
    buff.中毒几率,
    buff.火焰伤害,
    buff.冰冻几率,
    buff.生命偷取,
    buff.暴击几率,
    buff.暴击伤害倍率,
    buff.击退几率,
    buff.攻击吸能,
    buff.幸运一击,
  ];
  const armor = [
    buff.防御加成,
    buff.防御倍率,
    buff.闪避几率,
    buff.固定伤害减免,
    buff.受击回能,
    buff.中毒几率,
  ];

  let extra = [];
  if (item instanceof ports.types.weapon) extra = [...weapon];
  else if (item instanceof ports.types.armor) extra = [...armor];
  return [...common, ...extra];
}

function rollBuffValue(item, type, factor, ports) {
  const buff = ports.data.fusionBuffType;
  let value = 0;
  switch (type) {
    case buff.攻击加成:
      value = Math.round((1 + ports.random() * 1) * factor);
      break;
    case buff.攻击倍率:
      value = Math.min(0.15, (0.02 + ports.random() * 0.05) * factor);
      break;
    case buff.耐久加成:
      value = Math.round((3 + ports.random() * 7) * factor);
      break;
    case buff.耐久倍率:
      value = Math.min(0.75, (0.05 + ports.random() * 0.1) * factor);
      break;
    case buff.范围加成:
      if (
        item instanceof ports.types.weapon &&
        item.自定义数据.has('攻击范围') &&
        item.自定义数据.get('攻击范围') > 1 &&
        ports.random() < 0.5
      )
        value = Math.round(1 * factor);
      break;
    case buff.冷却缩减:
      if (
        item instanceof ports.types.weapon &&
        item.自定义数据.has('冷却回合') &&
        item.自定义数据.get('冷却回合') > 0 &&
        ports.random() < 0.5
      )
        value = Math.round(1 * factor);
      break;
    case buff.冷却倍率:
      if (
        item instanceof ports.types.weapon &&
        item.自定义数据.has('冷却回合') &&
        item.自定义数据.get('冷却回合') > 0 &&
        ports.random() < 0.5
      )
        value = Math.min(0.25, (0.03 + ports.random() * 0.08) * factor);
      break;
    case buff.防御加成:
      value = Math.round((1 + ports.random() * 0.5) * factor);
      break;
    case buff.防御倍率:
      value = Math.min(0.15, (0.02 + ports.random() * 0.05) * factor);
      break;
    case buff.固定伤害减免:
      value = Math.round(ports.random() * 1 * factor);
      break;
    case buff.受击回能:
      value = Math.round((1 + ports.random() * 3) * factor);
      break;
    case buff.中毒几率:
    case buff.冰冻几率:
    case buff.生命偷取:
    case buff.击退几率:
    case buff.攻击吸能:
    case buff.火焰伤害:
    case buff.闪避几率:
      value = Math.min(0.2, (0.03 + ports.random() * 0.1) * factor);
      break;
    case buff.暴击几率:
      value = Math.min(0.1, (0.01 + ports.random() * 0.05) * factor);
      break;
    case buff.暴击伤害倍率:
      value = Math.min(0.5, (0.05 + ports.random() * 0.2) * factor);
      break;
    case buff.幸运一击:
      value = Math.min(0.08, (0.01 + ports.random() * 0.03) * factor);
      break;
  }
  return value;
}

function capStackedBuff(item, type, entry, value, ports) {
  if (typeof entry.value !== 'number' || typeof value !== 'number') return;
  const buff = ports.data.fusionBuffType;
  entry.value += value;

  let cap = 1.0;
  if (
    type.includes('MULTIPLIER') ||
    type.includes('CHANCE') ||
    type.includes('STEAL') ||
    type.includes('PERCENT')
  ) {
    cap =
      {
        [buff.攻击倍率]: 0.3,
        [buff.冷却倍率]: 0.5,
        [buff.耐久倍率]: 0.75,
        [buff.防御倍率]: 0.3,
        [buff.中毒几率]: 0.4,
        [buff.冰冻几率]: 0.4,
        [buff.生命偷取]: 0.3,
        [buff.击退几率]: 0.4,
        [buff.攻击吸能]: 0.3,
        [buff.火焰伤害]: 0.4,
        [buff.闪避几率]: 0.3,
        [buff.暴击几率]: 0.2,
        [buff.暴击伤害倍率]: 1.0,
        [buff.幸运一击]: 0.15,
      }[type] || 1.0;
    entry.value = Math.min(entry.value, cap);
  } else if (type === buff.冷却缩减) {
    const baseCooldown = item.自定义数据.get('冷却回合') || 1;
    cap = baseCooldown > 0 ? baseCooldown - 1 : 0;
    entry.value = Math.max(0, Math.min(entry.value, cap));
    cap = 99999;
  } else if (type === buff.固定伤害减免) {
    cap = 3;
    entry.value = Math.min(entry.value, cap);
  } else if (type === buff.受击回能) {
    cap = 10;
    entry.value = Math.min(entry.value, cap);
  } else if (type === buff.范围加成 && item.自定义数据.has('攻击范围')) {
    cap = Math.floor(item.自定义数据.get('攻击范围') * 0.3);
    entry.value = Math.min(entry.value, cap);
  } else if (type.includes('加成')) {
    entry.value = Math.min(entry.value, 5);
  }
}

function applyDurabilityBuffs(item, buffs, ports) {
  const multiplier = buffs.find((buff) => buff.type === 'DURABILITY_MULTIPLIER');
  if (multiplier) {
    item.自定义数据.set(
      '原耐久',
      Math.round(item.自定义数据.get('原耐久') * (1 + multiplier.value) * 10) / 10,
    );
    item.自定义数据.set('耐久', Math.round(item.自定义数据.get('耐久') * (1 + multiplier.value) * 10) / 10);
  }
  const bonus = buffs.find((buff) => buff.type === 'DURABILITY_BONUS');
  if (bonus) {
    item.自定义数据.set('原耐久', item.自定义数据.get('原耐久') + bonus.value);
    item.自定义数据.set('耐久', item.自定义数据.get('耐久') + bonus.value);
  }
}

/** Add random fused buffs while retaining the monster-drop-specific pool and stacking policy. */
export function addMonsterDropBuffs(actor, item, ports) {
  if (!(item instanceof ports.types.weapon || item instanceof ports.types.armor)) return;
  if (!item.自定义数据) item.自定义数据 = new Map();
  const buffs = item.自定义数据.get('fusedBuffs') || [];
  const maxBuffs = 1 + Math.floor(ports.random() * 2) * (actor.attributes.掉落倍率 > 1 ? 2 : 1);
  const pool = buildBuffPool(item, ports);

  let added = 0;
  for (let i = 0; i < 5 && added < maxBuffs; i++) {
    if (pool.length === 0) break;
    const type = pool[Math.floor(ports.random() * pool.length)];
    let factor = 0.2 + ports.random() * 0.4;
    if (actor.attributes.掉落倍率 > 1) factor *= 1 + (actor.attributes.掉落倍率 - 1) * 0.5;
    const value = rollBuffValue(item, type, factor, ports);

    if (value > 0 && type) {
      const existing = buffs.find((buff) => buff.type === type);
      if (existing) capStackedBuff(item, type, existing, value, ports);
      else buffs.push({ type, value });
      added++;

      const index = pool.indexOf(type);
      if (index > -1) pool.splice(index, 1);
    }
  }

  if (buffs.length > 0) {
    item.自定义数据.set('fusedBuffs', buffs);
    applyDurabilityBuffs(item, buffs, ports);
  }
}
