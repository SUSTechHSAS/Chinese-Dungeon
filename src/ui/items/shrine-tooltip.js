export function formatShrineTooltip(item) {
  if (item.自定义数据.get('已许愿')) {
    return `${item.名称}\n${item.效果描述}`;
  }
  return `${item.名称}\n品质：${'★'.repeat(item.品质)}\n${item.效果描述}`;
}
