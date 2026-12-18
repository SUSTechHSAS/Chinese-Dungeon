/** DOM lookup and optional controls stay outside history/graph operations. */
export function updateEditorHistoryButtons(ports) {
  const undoButton = ports.document.getElementById('编辑器撤回按钮');
  const redoButton = ports.document.getElementById('编辑器重做按钮');
  if (undoButton) undoButton.disabled = ports.undoStack.length <= 1;
  if (redoButton) redoButton.disabled = ports.redoStack.length === 0;
}
