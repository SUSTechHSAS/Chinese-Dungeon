import { roundDurability } from '../../features/items/durability.js';
/** Format a seed tooltip without reading runtime or player state directly. */
export function formatPlantingSeedTooltip(item, plant, getPlantType, baseTooltip) {
  let tooltip = baseTooltip();
  const durability = item.自定义数据.get('耐久');
  if (durability !== undefined && durability !== null) {
    const Plant = getPlantType();
    const temporaryPlant = new Plant({ 强化: item.强化 });
    const originalDurability = temporaryPlant.自定义数据.get('原耐久');
    tooltip += `\n剩余攻击次数: ${roundDurability(durability)}/${roundDurability(originalDurability)}`;
  }
  return tooltip;
}
