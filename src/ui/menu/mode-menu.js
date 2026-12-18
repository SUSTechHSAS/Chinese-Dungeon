export function getModeMenuElement(document, id) {
  return document.getElementById(id);
}

export function resetModeMenuButtons(dom) {
  dom.querySelectorAll('#游戏模式选项 .菜单按钮, #返回主菜单按钮').forEach((button) => {
    button.style.opacity = '1';
    button.style.transform = 'translateY(0px)';
  });
}
