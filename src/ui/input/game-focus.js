/** A closed game modal returns keys to the canvas, never to a hidden input or an older modal.
 * Do not steal focus when another live view has already taken it. */
export function restoreGameSurfaceFocus(document, closedView) {
  const active = document.activeElement;
  if (
    active &&
    active !== document.body &&
    active !== document.documentElement &&
    !closedView?.contains(active)
  )
    return false;
  const canvas = document.getElementById('dungeonCanvas');
  if (!canvas?.isConnected || typeof canvas.focus !== 'function') return false;
  if (!canvas.hasAttribute('tabindex')) canvas.setAttribute('tabindex', '-1');
  canvas.focus({ preventScroll: true });
  return document.activeElement === canvas;
}
