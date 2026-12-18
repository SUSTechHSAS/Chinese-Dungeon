export function formatCleansingStoneTooltip(item) {
  return `${item.获取名称()}\n品质：${'★'.repeat(item.品质)}\n${item.效果描述}`;
}
