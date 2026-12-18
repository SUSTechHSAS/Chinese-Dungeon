export function createCollectionEffectPlan(ports, item, useChineseChannel) {
  const color = item.类型 === '金币' ? ports.data.getCoinColor() : item.颜色表[item.颜色索引] || '#FFF';
  if (useChineseChannel) {
    return {
      channel: 'chinese',
      color,
      type: '文本',
      getText: () => item.显示图标,
    };
  }

  const html = ports.icons.getHTML().call(void 0, item.显示图标);
  const type = html.startsWith('<img') ? '滤镜' : '文本';
  return { channel: 'graphic', color, type, html };
}
