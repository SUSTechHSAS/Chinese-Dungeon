/** Project an editor context-menu event onto the explicit editor property capability. */
export function handleEditorContextMenu(event, ports) {
  event.preventDefault();
  const rect = ports.getCanvasRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const gridX = Math.floor(ports.getCameraX() + x / ports.getCellSize());
  const gridY = Math.floor(ports.getCameraY() + y / ports.getCellSize());
  if (gridX < 0 || gridX >= ports.getDungeonSize() || gridY < 0 || gridY >= ports.getDungeonSize()) return;

  const openPropertyEditor = ports.getOpenPropertyEditor();
  const cell = ports.getCell(gridY, gridX);
  Reflect.apply(openPropertyEditor, undefined, [cell, gridX, gridY]);
}
