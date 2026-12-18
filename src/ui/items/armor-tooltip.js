import { insertEquipmentStats } from './tooltip.js';

export function formatArmorTooltip(item, getBaseTooltip) {
  const lines = getBaseTooltip().split('\n');
  const armorStats = [`防御力：${item.最终防御力.toFixed(1)}`];
  return insertEquipmentStats(lines, armorStats, () => item.获取名称());
}
