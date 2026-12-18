export function syncDormantWaterMonsterIcon(monster, mode, waterIcon) {
  if (monster.图标 !== ' ' && mode !== '地图编辑器') monster.图标 = ' ';
  if (monster.图标 === ' ' && mode === '地图编辑器') monster.图标 = waterIcon;
}
