export function formatMagnetTooltip(item) {
  const range = item.自定义数据.get('吸取范围');
  const energyCost = item.自定义数据.get('能量消耗');
  return `${item.获取名称()}\n类型：${item.类型}\n品质：${'★'.repeat(item.品质)}\n效果：${item.效果描述}\n吸取范围: ${range}x${range}\n能量消耗: ${energyCost}`;
}
