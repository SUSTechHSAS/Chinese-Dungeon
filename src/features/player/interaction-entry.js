/** Coordinate interaction admission, prediction, editor mode switching and world interaction. */
export function attemptPlayerInteraction(actor, ports) {
  if (ports.isDeathScreenVisible()) return;

  const selectedActor = ports.selectActor(actor);
  if (ports.isOnline()) ports.sendInteraction();
  if (ports.canInterruptAutoMove()) ports.stopAutoMove();

  if (ports.isMapEditor()) {
    const button = ports.captureInteractionButton();
    if (ports.getEditorMode() === '传送') {
      ports.setEditorMode('编辑');
      ports.notify('已切换到编辑模式', '信息');
      ports.clearInteractionButton(button);
    } else {
      ports.setOldEditorMode(ports.getEditorMode());
      ports.setEditorMode('传送');
      ports.hideTeleportToolPanels();
      ports.notify('传送模式已开启：点击地图进行传送', '信息');
      ports.highlightInteractionButton(button);
    }
    ports.clearEditorSelection();
    ports.clearInventoryHighlights();
    ports.draw();
    ports.updateEditorQuickAccess();
    return;
  }

  return ports.interactWithWorld(selectedActor);
}
