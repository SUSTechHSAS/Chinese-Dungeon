export function formatPotionTooltip(item, getBaseTooltip) {
  return [
    getBaseTooltip(),
    `效果类型: ${item.自定义数据.get('效果类型')} `,
    `持续时间: ${item.持续时间} 回合`,
    `强度: +${item.强度} `,
  ].join('\n');
}
