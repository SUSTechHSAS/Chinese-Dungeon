/** A targeting click must be inside the actual canvas, not an overlay or empty page margin. */
export function projectVisibleSniperTarget(view, clientX, clientY) {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  const rect = view.canvas.getBoundingClientRect();
  if (
    !(rect.width > 0 && rect.height > 0) ||
    clientX < rect.left ||
    clientX >= rect.left + rect.width ||
    clientY < rect.top ||
    clientY >= rect.top + rect.height
  )
    return null;
  const size = view.cellSize;
  if (!Number.isFinite(size) || size <= 0) return null;
  const x = Math.floor(view.cameraX + (clientX - rect.left) / size);
  const y = Math.floor(view.cameraY + (clientY - rect.top) / size);
  return Number.isSafeInteger(x) && Number.isSafeInteger(y) ? { x, y } : null;
}
