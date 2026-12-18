function openCustomGameAfterSelection(ports) {
  ports.rules.hideModeMenu();
  ports.rules.showCustomGame();
}

export function selectDefaultGameMode(ports) {
  ports.world.setDungeonGenerationMode('default');
  ports.ui.setSeedFilterVisibility(true);
  openCustomGameAfterSelection(ports);
}

export function selectCaveGameMode(ports) {
  ports.world.setDungeonGenerationMode('cave');
  ports.ui.setSeedFilterVisibility(false);
  openCustomGameAfterSelection(ports);
}

export function selectMazeGameMode(ports) {
  ports.world.setDungeonGenerationMode('maze');
  openCustomGameAfterSelection(ports);
}
