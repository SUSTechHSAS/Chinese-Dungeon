export function formatKeyTooltip(item) {
  return [
    `类型：${item.类型} `,
    `品质：${'★'.repeat(item.品质)} `,
    `房间 ID：${item.自定义数据.get('对应门ID') == -1 ? '万能' : item.自定义数据.get('对应门ID')} `,
    `层数：${item.自定义数据.get('地牢层数') == -1 ? '万能' : item.自定义数据.get('地牢层数')} `,
  ].join('\n');
}
