import { roundDurability } from '../../features/items/durability.js';
export function formatRevealingScrollTooltip(item, getBaseTooltip) {
  if (item.自定义数据.get('已解锁')) {
    const lines = getBaseTooltip().split('\n');
    const effectIndex = lines.findIndex((line) => line.startsWith('效果描述：'));
    const durability = `耐久：${roundDurability(item.自定义数据.get('耐久'))} / ${roundDurability(item.自定义数据.get('原耐久'))}`;
    if (effectIndex !== -1) lines.splice(effectIndex, 0, durability);
    else lines.push(durability);
    return lines.join('\n');
  }
  return '布满古老符文的卷轴，散发着神秘能量...';
}
