export function enterTutorialLayer(game, ui) {
  game.是否为教程层 = true;
  game.教程阶段 = 0;
  ui.教程提示已显示 = false;
}

export function leaveTutorialLayer(game) {
  game.是否为教程层 = false;
}

export function completeTutorial(game) {
  game.最高教程阶段 = 6;
}
