export function getMinimapCanvasElement(document) {
  return document.getElementById('小地图');
}

export function getSavedLevelMinimapCanvas(document, canvasId) {
  return document.getElementById(canvasId);
}

export function initializeMinimapCanvas(document, getDungeonSize, getScale) {
  const minimap = getMinimapCanvasElement(document);
  minimap.width = getDungeonSize() * getScale();
  minimap.height = getDungeonSize() * getScale();
  // The minimap keeps an ImageData snapshot of its corridor layer (features/rendering/minimap.js).
  // A canvas that is read back may be moved between GPU and CPU rasterization by the browser, which
  // would make an older snapshot differ from fresh strokes; willReadFrequently keeps it on one path.
  // The first getContext call fixes the attributes, and every later call returns this context.
  return minimap.getContext('2d', { willReadFrequently: true });
}
