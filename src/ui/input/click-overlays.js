export function dismissCanvasClickOverlay(ports) {
  if (ports.isInventoryVisible()) {
    ports.toggleInventory();
    ports.getDocument().getElementById('浮动提示框').style.display = 'none';
    return true;
  }
  if (ports.isTutorialHintVisible()) {
    ports.closeTutorialHint();
    return true;
  }
  if (ports.getDocument().getElementById('设置菜单').classList.contains('显示')) {
    ports.toggleSettingsMenu();
    return true;
  }
  if (ports.getDocument().getElementById('教程回放窗口').style.display === 'block') {
    ports.closeTutorialReplay();
    return true;
  }
  return false;
}
