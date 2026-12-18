/** Inventory sorting button wiring over explicit UI and rule ports. */
const SORTABLE_GAME_STATES = Object.freeze(['游戏中', '编辑器游玩', '图鉴']);

export function getInventorySortingButton(document) {
  return document.getElementById('背包整理按钮');
}

export function bindInventorySortingButton(ports) {
  const button = ports.getButton();
  ports.on(button, 'click', () => {
    if (SORTABLE_GAME_STATES.includes(ports.getGameState())) ports.sort();
  });
}
