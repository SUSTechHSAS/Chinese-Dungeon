/** Document-level inventory dismiss behavior over explicit UI and rule ports. */
export function handleInventoryOutsideClick(event, ports) {
  const dialog = ports.document.querySelector('.背包弹窗');
  const inventoryArea = ports.document.querySelector('.背包弹窗 .物品容器');
  void dialog;
  void inventoryArea;

  if (
    ports.document.getElementById('全局设置窗口').style.display === 'block' &&
    !event.target.closest('#全局设置窗口') &&
    !event.target.closest('#全局设置按钮')
  ) {
    ports.closeGlobalSettings();
  }
  if (
    ports.getInventoryVisible() &&
    !event.target.closest('.背包弹窗') &&
    !event.target.closest('#背包按钮')
  ) {
    ports.toggleInventory();
  } else if (
    ports.getTutorialHintVisible() &&
    !event.target.closest('#教程提示窗口') &&
    !event.target.closest('#游戏模式选择菜单')
  ) {
    ports.closeTutorialHint();
  } else if (
    ports.document.getElementById('设置菜单').classList.contains('显示') &&
    !event.target.closest('#设置按钮')
  ) {
    ports.toggleSettingsMenu();
  } else if (
    ports.document.getElementById('教程回放窗口').style.display === 'block' &&
    !event.target.closest('.教程提示窗口') &&
    !event.target.closest('#回放教程按钮')
  ) {
    ports.closeTutorialReplay();
  }

  if (!event.target.closest('.物品条目') && ports.getInventoryVisible()) {
    ports.document.getElementById('浮动提示框').style.display = 'none';
    ports.document.querySelectorAll('.物品条目').forEach((element) => {
      element.classList.remove('active');
      if (element.__物品实例) {
        element.__物品实例.isActive = false;
      }
    });
  }
}

export function bindInventoryOutsideClick(ports) {
  ports.on(ports.getDocument(), 'click', (event) => handleInventoryOutsideClick(event, ports));
}
