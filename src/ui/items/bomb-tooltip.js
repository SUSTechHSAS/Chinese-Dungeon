export function formatBombTooltip(item, getBaseTooltip) {
  return [getBaseTooltip(), `效果描述：${item.自定义数据.get('效果描述')}`].join('\n');
}
