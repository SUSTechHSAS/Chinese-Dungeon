export function formatTreasureRingTooltip(item) {
  return [
    `${item.获取名称()}`,
    `类型：${item.类型}`,
    `生效层数：${item.自定义数据.get('生效层数')}`,
    `效果描述：${item.效果描述}`,
  ].join('\n');
}
