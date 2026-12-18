/** A single ordered binding vocabulary is used when leaving and returning to the editor. */
export const editorCanvasBindings = Object.freeze(
  [
    ['mousedown', 'getMouseDown'],
    ['mousemove', 'getMouseMove'],
    ['mouseup', 'getMouseUp'],
    ['touchstart', 'getTouchStart'],
    ['touchmove', 'getTouchMove'],
    ['touchend', 'getTouchEnd'],
    ['contextmenu', 'getContextMenu'],
  ].map(Object.freeze),
);

export function switchEditorCanvasBindings(ports, editing) {
  if (editing) ports.events.off(ports.canvas, 'click', ports.effects.getMapClick(ports.actor));
  const method = editing ? 'on' : 'off';
  for (const [event, selector] of editorCanvasBindings)
    ports.events[method](ports.canvas, event, ports.effects[selector](ports.actor));
  if (!editing) ports.events.on(ports.canvas, 'click', ports.effects.getMapClick(ports.actor));
}
