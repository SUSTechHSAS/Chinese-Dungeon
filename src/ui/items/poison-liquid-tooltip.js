export function getPoisonLiquidTooltip(item) {
  return `【毒液】\n剩余: ${item.自定义数据.get('倒计时')}回合\n接触会中毒(${item.自定义数据.get('中毒强度')}伤害/回合)`;
}
