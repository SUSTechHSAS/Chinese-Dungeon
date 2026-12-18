import { buffDefinitions, isRatioBuff } from '../../features/buffs/definitions.js';

export function formatBuffValue(type, value, getTypes) {
  if (isRatioBuff(type) || type === getTypes().幸运一击) return `${(value * 100).toFixed(1)}%`;
  if (type.includes('REDUCTION') && type !== getTypes().固定伤害减免) return `${value.toFixed(1)}`;
  return `+${value.toFixed(1)}`;
}

/** One ordered display policy table replaces the per-type switch; unknown IDs retain their fallback. */
export function formatBuffDescription(buff, getTypes, definitions = buffDefinitions) {
  const type = buff.type;
  const definition = definitions.find(({ key }) => type === getTypes()[key]);
  if (!definition) {
    if (type === 'MATERIAL_CHANGE' || type === 'RUST_INCREASE') return;
    return `未知强化: ${buff.type}`;
  }
  if (definition.remaining === 'sharpen') {
    return `${definition.label}${buff.value.toFixed(0)} (剩余${buff.usesLeft}次)`;
  }
  if (definition.remaining === 'optional' && buff.usesLeft) {
    return `${definition.label} ${formatBuffValue(buff.type, buff.value, getTypes)} (剩余 ${buff.usesLeft} 次)`;
  }
  return `${definition.label}${definition.compact ? '' : ' '}${formatBuffValue(buff.type, buff.value, getTypes)}${definition.suffix || ''}`;
}
