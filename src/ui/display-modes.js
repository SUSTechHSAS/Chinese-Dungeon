export function toggleTextMode(ports) {
  ports.game.setChineseMode(ports.game.getTextMode());
  ports.render.setIconMap(
    ports.game.getChineseMode() ? ports.data.getChineseIcons() : ports.data.getOriginalIcons(),
  );
  const iconMap = ports.render.getIconMap();
  ports.render.setStairIcons({ 下楼: iconMap.下楼楼梯, 上楼: iconMap.上楼楼梯 });

  ports.dom.getBagButton().innerHTML = ports.icons.getIconHTML().call(void 0, '背包按钮');
  ports.dom.getInteractButton().innerHTML = ports.icons.getIconHTML().call(void 0, '互动按钮');

  const organizeIcon = ports.dom.getOrganizeIcon();
  const organizeText = ports.dom.getOrganizeText();
  if (organizeIcon && organizeText) {
    organizeIcon.style.display = ports.game.getTextMode() ? 'none' : 'inline';
    organizeText.style.display = ports.game.getTextMode() ? 'inline' : 'none';
  }

  ports.effects.updateInventory().call(void 0);
  ports.effects.updateEquipment().call(void 0);
  if (ports.game.getGameState() === '地图编辑器') ports.effects.updateEditorQuickAccess().call(void 0);
  ports.effects.draw().call(void 0);
}

export function toggleAnimationMode(ports) {
  ports.render.setAnimationMode(!ports.render.getAnimationMode());
  const button = ports.dom.getAnimationButton();
  if (button) button.textContent = ports.render.getAnimationMode() ? '已切换为自动' : '已切换为回合制';
}
