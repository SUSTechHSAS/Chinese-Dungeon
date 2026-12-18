import { roundDurability } from '../../features/items/durability.js';
export function formatTimeCompassTooltip(item, getBaseTooltip) {
  const lines = getBaseTooltip().split('\n');
  const stackIndex = lines.findIndex((line) => line.startsWith('堆叠：'));
  if (stackIndex !== -1) lines.splice(stackIndex, 1);

  const stats = [
    `能量消耗：${item.自定义数据.get('能量消耗')}`,
    `跳过回合：${item.自定义数据.get('跳过回合数')}`,
    `剩余次数：${roundDurability(item.自定义数据.get('耐久'))} / ${roundDurability(item.自定义数据.get('原耐久'))}`,
  ];

  const qualityIndex = lines.findIndex((line) => line.startsWith('品质：'));
  if (qualityIndex !== -1) lines.splice(qualityIndex + 1, 0, ...stats);
  else lines.unshift(...stats);

  return lines.join('\n');
}
