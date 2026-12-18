/** Ordered rules preserve switch precedence, including user-reassigned type IDs. */
const materialPools = [
  {
    matches: (item, ports) => ports.isBomb(item),
    weapon: ['攻击加成', '火焰伤害', '暴击几率', '击退几率'],
    armor: ['防御加成', '固定伤害减免', '火焰伤害'],
    common: ['耐久加成'],
  },
  { matches: (item, ports) => ports.isBloodBucket(item), blood: true },
  {
    matches: (item, ports) => ports.isScroll(item),
    weapon: ['冷却缩减', '范围加成', '攻击倍率', '攻击吸能', '暴击伤害倍率'],
    armor: ['防御倍率', '闪避几率', '受击回能', '中毒几率'],
    common: ['冰冻几率', '耐久倍率'],
  },
  {
    matches: (item) => item.类型 === '药水',
    weapon: ['生命偷取', '中毒几率', '暴击伤害倍率', '攻击吸能'],
    armor: ['防御加成', '受击回能', '中毒几率'],
    common: ['耐久加成'],
  },
  {
    matches: (item, ports) => ports.isKey(item),
    weapon: ['幸运一击', '暴击几率'],
    common: ['耐久加成'],
  },
];

export function selectMaterialPool(context, material, buffs, ports) {
  const policy = materialPools.find((rule) => rule.matches(material, ports));
  if (!policy) return [];
  if (policy.blood) {
    if (context.isWeapon) contributeBloodBucket(material, buffs, ports);
    return [];
  }
  const pool = [];
  const append = (keys) => {
    for (const key of keys || []) pool.push(ports.getTypes()[key]);
  };
  if (context.isWeapon) append(policy.weapon);
  if (context.isArmor) append(policy.armor);
  append(policy.common);
  return pool;
}

function contributeBloodBucket(material, buffs, ports) {
  // The otherwise unused chance intentionally retains the first enhancement getter read.
  const chance = 0.3 + (material.强化 ? 0.2 : 0);
  const ratio = 0.2 + (material.强化 ? 0.1 : 0);
  const existing = buffs.find((buff) => buff.type === ports.getTypes().生命偷取);
  if (existing) existing.value = Math.min(0.5, existing.value + 0.1);
  else buffs.push({ type: ports.getTypes().生命偷取, value: ratio });
}

function materialDurability(context, material, random, ports) {
  return ports.isKey(material)
    ? Math.round((2 + random() * 5 + (context.gold > 0 ? context.gold / 5 : 0)) * context.boost * 0.8)
    : Math.round((5 + random() * 20) * context.boost);
}

function materialRange(context, material, random) {
  return context.isWeapon &&
    context.weapon.自定义数据.has('攻击范围') &&
    context.weapon.自定义数据.get('攻击范围') > 1 &&
    random() < 0.7
    ? Math.round(1 * context.boost)
    : 0;
}

function materialCriticalChance(context, material, random, ports) {
  if (!ports.isKey(material)) return Math.min(0.25, (0.03 + random() * 0.1) * context.boost);
  const qualityBonus = material.品质 * 0.018;
  const goldBonus = context.gold > 10 ? 0.025 : context.gold > 0 ? 0.012 : 0;
  return Math.min(0.22, (0.025 + qualityBonus + goldBonus) * context.boost);
}

function materialLuckyStrike(context, material, random, ports) {
  if (ports.isKey(material)) {
    const qualityBonus = material.品质 * 0.022;
    const goldBonus = context.gold > 10 ? 0.03 : context.gold > 0 ? 0.018 : 0;
    return Math.min(0.28, (0.035 + qualityBonus + goldBonus) * context.boost);
  }
  return Math.min(0.25, (0.02 + material.品质 * 0.015 + (context.weapon.品质 - 1) * 0.01) * context.boost);
}

const materialChance = (context, material, random) => Math.min(0.4, (0.05 + random() * 0.2) * context.boost);
const materialFormulas = [
  ['攻击加成', (c, m, r) => Math.round((1 + r() * 3) * c.boost)],
  ['攻击倍率', (c, m, r) => Math.min(0.3, (0.03 + r() * 0.12) * c.boost)],
  ['冷却缩减', (c, m, r) => Math.round((1 + r() * 1) * c.boost)],
  ['冷却倍率', (c, m, r) => Math.min(0.5, (0.05 + r() * 0.15) * c.boost)],
  ['耐久加成', materialDurability],
  ['耐久倍率', (c, m, r) => Math.min(1.5, (0.1 + r() * 0.25) * c.boost)],
  ['范围加成', materialRange],
  ['防御加成', (c, m, r) => Math.round((1 + r() * 2) * c.boost)],
  ['防御倍率', (c, m, r) => Math.min(0.3, (0.05 + r() * 0.1) * c.boost)],
  ...['中毒几率', '冰冻几率', '生命偷取', '击退几率', '攻击吸能', '火焰伤害', '闪避几率'].map((key) => [
    key,
    materialChance,
  ]),
  ['暴击几率', materialCriticalChance],
  ['暴击伤害倍率', (c, m, r) => Math.min(1.0, (0.1 + r() * 0.4) * c.boost)],
  ['固定伤害减免', (c, m, r) => Math.round((1 + r() * 1) * c.boost)],
  ['受击回能', (c, m, r) => Math.round((3 + r() * 7) * c.boost)],
  ['幸运一击', materialLuckyStrike],
];

const goldPools = {
  weapon: [
    '攻击加成',
    '攻击倍率',
    '冷却缩减',
    '耐久加成',
    '暴击几率',
    '范围加成',
    '中毒几率',
    '冰冻几率',
    '火焰伤害',
    '幸运一击',
  ],
  armor: ['防御加成', '防御倍率', '耐久加成', '闪避几率', '固定伤害减免', '受击回能', '中毒几率'],
  other: ['耐久加成'],
};
const goldFormulas = [
  ['攻击加成', (c, r) => Math.round((1 + r(3) * 1.5) * c.boost)],
  ['攻击倍率', (c, r) => Math.min(0.1, (0.01 + r(4) * 0.04) * c.boost)],
  ['冷却缩减', (c, r) => Math.round(r(5) * 1 * c.boost)],
  ['耐久加成', (c, r) => Math.round((5 + r(6) * 15) * c.boost)],
  ['防御加成', (c, r) => Math.round((1 + r(7) * 1) * c.boost)],
  ['防御倍率', (c, r) => Math.min(0.15, (0.02 + r(8) * 0.05) * c.boost)],
  ['暴击几率', (c, r) => Math.min(0.08, (0.01 + r(9) * 0.025) * c.boost)],
  [
    '范围加成',
    (c) =>
      c.isWeapon && c.weapon.自定义数据.has('攻击范围') && c.weapon.自定义数据.get('攻击范围') > 1
        ? Math.round(1 * c.boost)
        : 0,
  ],
  ['闪避几率', (c, r) => Math.min(0.05, (0.01 + r(10) * 0.02) * c.boost)],
  ['固定伤害减免', (c, r) => Math.round(r(11) * 1 * c.boost)],
  ['受击回能', (c, r) => Math.round((2 + r(12) * 5) * c.boost)],
  ['中毒几率', (c, r) => Math.min(0.15, (0.02 + r(13) * 0.05) * c.boost)],
  ['冰冻几率', (c, r) => Math.min(0.15, (0.02 + r(14) * 0.05) * c.boost)],
  ['火焰伤害', (c, r) => Math.min(0.15, (0.02 + r(15) * 0.05) * c.boost)],
  ['幸运一击', (c, r) => Math.min(0.12, (0.015 + r(16) * 0.035) * c.boost)],
];

export function calculateMaterialValue(type, context, material, random, ports) {
  const rule = materialFormulas.find(([key]) => type === ports.getTypes()[key]);
  return rule ? rule[1](context, material, random, ports) : 0;
}

export function selectGoldPool(context, ports) {
  const keys = goldPools[context.isWeapon ? 'weapon' : context.isArmor ? 'armor' : 'other'];
  return keys.map((key) => ports.getTypes()[key]);
}

export function calculateGoldValue(type, context, random, ports) {
  const rule = goldFormulas.find(([key]) => type === ports.getTypes()[key]);
  return rule ? rule[1](context, random) : 0;
}
