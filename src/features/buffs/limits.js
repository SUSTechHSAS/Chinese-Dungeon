import { buffDefinitionsByKey, ratioLimitKeys } from './definitions.js';

/** Only call for accumulated values. First insertion and the blood-water gift have different contracts. */
export function applyBuffLimit(existing, type, getTypes, { mode = 'merge', weapon } = {}) {
  const readType = typeof type === 'function' ? type : () => type;
  if (
    readType().includes('MULTIPLIER') ||
    readType().includes('CHANCE') ||
    readType().includes('STEAL') ||
    readType().includes('PERCENT')
  ) {
    const capField = mode === 'gold' ? 'goldCap' : 'ratioCap';
    const keys = mode === 'gold' ? [...ratioLimitKeys, '幸运一击'] : ratioLimitKeys;
    const caps = Object.fromEntries(
      keys.map((key) => [getTypes()[key], buffDefinitionsByKey[key][capField]]),
    );
    const cap = caps[readType()] || 1;
    existing.value = Math.min(existing.value, cap);
  } else if (readType() === getTypes().冷却缩减) {
    let cap = 5;
    if (mode === 'gold') {
      const cooldown = weapon.自定义数据.get('冷却回合') || 1;
      cap = cooldown > 0 ? cooldown - 1 : 0;
    }
    existing.value = Math.max(0, Math.min(existing.value, cap));
  } else if (readType() === getTypes().固定伤害减免) {
    existing.value = Math.min(existing.value, mode === 'gold' ? 5 : 10);
  } else if (readType() === getTypes().受击回能) {
    existing.value = Math.min(existing.value, mode === 'gold' ? 20 : 30);
  } else if (readType() === getTypes().范围加成 && (mode === 'merge' || weapon.自定义数据.has('攻击范围'))) {
    const cap = mode === 'merge' ? 5 : Math.floor(weapon.自定义数据.get('攻击范围') * 0.5);
    existing.value = Math.min(existing.value, cap);
  } else if (readType().includes('加成')) {
    existing.value = Math.min(existing.value, 15);
  }
}

/** Preserve first-occurrence order, shallow copies, numeric-only accumulation and metadata. */
export function mergeBuffLists(first, second, getTypes) {
  const merged = new Map();
  const add = (buff) => {
    const existing = merged.get(buff.type);
    if (!existing) merged.set(buff.type, { ...buff });
    else if (typeof existing.value === 'number' && typeof buff.value === 'number') {
      existing.value += buff.value;
      applyBuffLimit(existing, () => buff.type, getTypes);
    }
  };
  (first || []).forEach(add);
  (second || []).forEach(add);
  return Array.from(merged.values());
}
