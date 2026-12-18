export function applyTerminalStyle(ports) {
  ports.dom.getBody().classList.toggle('命令行风格', ports.game.getTerminalMode());
  ports.render.setIconMap(
    ports.render.getIconTarget(),
    ports.game.getTerminalMode() ? ports.data.getTerminalIconMap() : ports.data.getOriginalIconMap(),
  );
  ports.render.setStairIcons(ports.render.getStairTarget(), {
    下楼: ports.render.getIconMap().下楼楼梯,
    上楼: ports.render.getIconMap().上楼楼梯,
  });
  ports.effects.updateElements().call(void 0);
  ports.effects.draw().call(void 0);
  ports.effects.updateInventory().call(void 0);
  ports.effects.updateEquipment().call(void 0);
}

export function updateTerminalElements(ports) {
  const bagButton = ports.dom.getBagButton();
  const interactButton = ports.dom.getInteractButton();
  const settingsButton = ports.dom.getSettingsButton();
  // These lookups are intentionally retained; the frozen HTML performs them.
  ports.dom.getHudToggleButton();
  ports.dom.getReplayTutorialButton();
  ports.dom.getSkipTutorialButton();
  const upButton = ports.dom.getUpButton();
  const downButton = ports.dom.getDownButton();
  const leftButton = ports.dom.getLeftButton();
  const rightButton = ports.dom.getRightButton();

  if (ports.game.getTerminalMode()) {
    bagButton.textContent = '[背包]';
    interactButton.textContent = '[互动]';
    settingsButton.textContent = '[设置]';
    upButton.textContent = '^';
    downButton.textContent = 'v';
    leftButton.textContent = '<';
    rightButton.textContent = '>';
  } else {
    bagButton.innerHTML = ports.icons.getIconHTML().call(void 0, ports.render.getIconMap().背包按钮);
    interactButton.innerHTML = ports.icons.getIconHTML().call(void 0, ports.render.getIconMap().互动按钮);
    settingsButton.innerHTML = '⚙️';
    upButton.textContent = '↑';
    downButton.textContent = '↓';
    leftButton.textContent = '←';
    rightButton.textContent = '→';
  }
}
