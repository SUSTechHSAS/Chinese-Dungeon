import { isPlayerContext } from '../player/context.js';

function requireActor(actor, ports) {
  if (!isPlayerContext(actor)) throw new TypeError('Inventory panel requires an explicit actor');
  if (typeof ports?.assertActor !== 'function')
    throw new TypeError('Inventory panel requires actor-bound capabilities');
  ports.assertActor(actor);
}

/** Toggle the local inventory and keep player movement/UI settlement in legacy order. */
export function toggleInventoryPanel(actor, ports) {
  requireActor(actor, ports);
  if (ports.isDeathScreenVisible(actor)) return;
  if (ports.isAutoMoveInterruptible(actor)) ports.stopAutoMove(actor);

  const searchBar = ports.view.getSearchBar();
  if (searchBar && !ports.isEditorMode(actor)) ports.view.hideSearchBar(searchBar);

  const panel = ports.view.getPanel();
  const fusionWindow = ports.view.getFusionWindow();
  const title = ports.view.getTitle(panel);
  const wasVisible = ports.view.isVisible(panel);
  const nativeInput = ports.prepareInventoryInput?.(actor, !wasVisible, panel, fusionWindow);
  if (nativeInput === false) return;

  try {
    if (wasVisible) {
      if (nativeInput !== true) {
        actor.attributes.允许移动--;
        actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
      }
      ports.view.hideFusionWindow(fusionWindow);
      ports.view.removeFusionVisibleClass(fusionWindow);
      ports.view.clearActiveEntries();
    } else {
      if (nativeInput !== true) actor.attributes.允许移动 += 1;
      if (ports.isEditorMode(actor)) {
        ports.view.hideFusionWindow(fusionWindow);
        ports.view.hideSortingButton();
        if (title) ports.view.setEditorTitle(title);
      } else {
        ports.updateFusionWindow(actor);
        ports.view.showFusionWindow(fusionWindow);
        ports.view.showSortingButton();
        ports.view.scheduleOpenAnimation(fusionWindow);
        if (title) ports.view.setGameplayTitle(title, actor.inventoryCapacity);
        ports.refreshInventory(actor);
      }
    }

    ports.setBackpackVisible(actor, !wasVisible);
    ports.view.setPanelVisible(panel, !wasVisible);
    ports.view.hideTooltip();
    ports.settleInventoryInput?.(actor, !wasVisible);
  } catch (error) {
    if (nativeInput === true) ports.cancelInventoryInput?.(actor);
    throw error;
  }
}
