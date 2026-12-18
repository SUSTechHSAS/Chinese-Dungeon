export function getScrollDisplayName(scroll) {
  return scroll.自定义数据.get('已解锁') ? scroll.名称 : '卷轴';
}

export function getScrollDisplayIcon(scroll, getLockedIcon) {
  return scroll.自定义数据.get('已解锁') ? scroll.图标 : getLockedIcon();
}

export function getScrollName(scroll) {
  return scroll.自定义数据.get('已解锁')
    ? `${scroll.显示名称} [${scroll.品质} 级]` + (scroll.强化 ? ' [强化]' : '')
    : '卷轴';
}

export function getScrollTooltip(scroll) {
  if (scroll.自定义数据.get('已解锁')) {
    return [
      `${scroll.获取名称()} `,
      `品质：${'★'.repeat(scroll.品质)} `,
      `材质：${scroll.材质}`,
      `能量消耗：${scroll.最终能量消耗} `,
      `效果描述：${scroll.效果描述} `,
    ].join('\n');
  }
  return `古老的卷轴，似乎透露着什么秘密...\n材质：${scroll.材质}`;
}
