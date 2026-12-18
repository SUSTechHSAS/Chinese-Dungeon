/** Mode-menu DOM event wiring over explicit UI and rule ports. */
export function createModeMenuElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
  };
}

export function bindModeMenuOpenEvents(ports) {
  const newGameButton = ports.getNewGameButton();
  if (newGameButton) {
    const tutorialButton = ports.getElementById('教程模式按钮');
    const tutorialReturnButton = ports.getElementById('返回游戏模式选择按钮_教程');

    ports.on(newGameButton, 'click', ports.getShowModeMenu());

    if (tutorialButton) {
      ports.on(tutorialButton, 'click', ports.getShowTutorialMenu());
    }

    if (tutorialReturnButton) {
      ports.on(tutorialReturnButton, 'click', () => {
        ports.invoke(ports.getHideTutorialMenu(), [ports.getShowModeMenu()]);
      });
    }
  }
}

export function bindModeMenuReturnEvents(ports) {
  const returnButton = ports.getReturnButton();
  if (returnButton) {
    ports.on(returnButton, 'click', () => {
      ports.invoke(ports.getHideModeMenu(), []);
      ports.invoke(ports.getShowMainMenu(), []);
    });
  }
}
