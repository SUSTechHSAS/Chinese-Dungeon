/** Display and accumulation policies reference the canonical keys in 融合Buff类型. */
export const buffDefinitions = Object.freeze(
  [
    { key: '攻击加成', label: '攻击力' },
    { key: '攻击倍率', label: '攻击力', ratioCap: 0.75, goldCap: 0.5 },
    { key: '冷却缩减', label: '冷却 -', suffix: '回合', compact: true },
    { key: '冷却倍率', label: '冷却缩减', ratioCap: 0.9, goldCap: 0.75 },
    { key: '耐久加成', label: '最大耐久' },
    { key: '耐久倍率', label: '最大耐久', ratioCap: 1.5, goldCap: 1 },
    { key: '范围加成', label: '攻击范围' },
    { key: '中毒几率', label: '附加中毒', ratioCap: 0.8, goldCap: 0.6 },
    { key: '火焰伤害', label: '附加燃烧', ratioCap: 0.8, goldCap: 0.6, remaining: 'optional' },
    { key: '冰冻几率', label: '附加冰冻', ratioCap: 0.8, goldCap: 0.6 },
    { key: '生命偷取', label: '生命偷取', ratioCap: 0.7, goldCap: 0.5 },
    { key: '防御加成', label: '防御力' },
    { key: '防御倍率', label: '防御力', ratioCap: 0.75, goldCap: 0.5 },
    { key: '暴击几率', label: '暴击几率', ratioCap: 0.6, goldCap: 0.4 },
    { key: '暴击伤害倍率', label: '暴击伤害', ratioCap: 2.5, goldCap: 1.5 },
    { key: '击退几率', label: '几率击退', ratioCap: 0.8, goldCap: 0.6 },
    { key: '攻击吸能', label: '攻击吸能', ratioCap: 0.7, goldCap: 0.5 },
    { key: '闪避几率', label: '闪避几率', ratioCap: 0.7, goldCap: 0.5 },
    { key: '固定伤害减免', label: '伤害减免' },
    { key: '受击回能', label: '受击回能' },
    { key: '幸运一击', label: '幸运一击', goldCap: 0.3 },
    { key: '协同效应', label: '协同效应' },
    { key: '磨刀石攻击加成', label: '磨刀石强化攻击: +', remaining: 'sharpen' },
    { key: '磨刀石冷却缩减', label: '磨刀石强化冷却: -', remaining: 'sharpen' },
  ].map(Object.freeze),
);

// Preserve the lookup order of the old computed-key cap table, including alias collisions.
export const ratioLimitKeys = Object.freeze([
  '攻击倍率',
  '冷却倍率',
  '耐久倍率',
  '防御倍率',
  '中毒几率',
  '冰冻几率',
  '生命偷取',
  '击退几率',
  '攻击吸能',
  '火焰伤害',
  '闪避几率',
  '暴击几率',
  '暴击伤害倍率',
]);

export const buffDefinitionsByKey = Object.freeze(
  Object.fromEntries(buffDefinitions.map((definition) => [definition.key, definition])),
);

/** Legacy custom IDs use the same lexical classification; LUCKY_STRIKE is intentionally not a ratio. */
export function isRatioBuff(type) {
  return (
    type.includes('MULTIPLIER') ||
    type.includes('CHANCE') ||
    type.includes('STEAL') ||
    type.includes('PERCENT')
  );
}
