import { insertWeaponEffects } from './tooltip.js';

export function getEarthSlamTooltip(item, getBaseTooltip) {
  const lines = getBaseTooltip().split('\n');
  const specificEffectLines = [`眩晕几率：${(item.眩晕几率 * 100).toFixed(0)}%`];
  return insertWeaponEffects(lines, specificEffectLines);
}
