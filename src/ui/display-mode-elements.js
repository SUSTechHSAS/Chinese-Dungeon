export function createDisplayModeElementPorts(getDocument) {
  return {
    getBagButton: () => getDocument().querySelector('#背包按钮'),
    getInteractButton: () => getDocument().querySelector('#互动按钮'),
    getOrganizeIcon: () => getDocument().querySelector('#背包整理按钮 .整理图标'),
    getOrganizeText: () => getDocument().querySelector('#背包整理按钮 .整理文本'),
    getAnimationButton: () => getDocument().getElementById('切换动画按钮'),
  };
}
