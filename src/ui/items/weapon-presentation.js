import { insertEquipmentStats, insertWeaponEffects } from './tooltip.js';

export function weaponName(item, getBaseItemName) {
  return getBaseItemName.call(item) + (item.自定义数据.get('攻击目标数') > 1 ? ' [范围武器]' : '');
}

export function weaponTooltip(item, baseTooltip, getIron) {
  const lines = baseTooltip.split('\n');
  const weaponStats = [];
  weaponStats.push(`攻击力：${item.攻击力.toFixed(1)}`);

  const 锈蚀度 = item.自定义数据.get('锈蚀度');
  if (item.材质 === getIron() && 锈蚀度 > 0) weaponStats.push(`锈蚀：攻击力 -${锈蚀度}`);
  weaponStats.push(`攻击范围：${item.最终攻击范围} 格`);

  if (item.自定义数据.has('攻击目标数') && item.自定义数据.get('攻击目标数') > 1) {
    weaponStats.push(`穿透数量：${item.自定义数据.get('攻击目标数')} 个`);
  }

  return insertEquipmentStats(lines, weaponStats, () => item.获取名称());
}

export function formatSpecialWeaponTooltip(item, getBaseTooltip, getEffects) {
  const lines = getBaseTooltip().split('\n');
  return insertWeaponEffects(lines, getEffects(item));
}
