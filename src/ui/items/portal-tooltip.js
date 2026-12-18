export function getPortalTooltip(item) {
  const isRandom = item.自定义数据.get('是否随机');
  const destination = isRandom
    ? '随机位置'
    : `(${item.自定义数据.get('目标X') ?? '未设置'}, ${item.自定义数据.get('目标Y') ?? '未设置'})`;
  return `${item.名称}\n品质：${'★'.repeat(item.品质)}\n传送目标: ${destination}\n${item.效果描述}`;
}
