export function getDungeonCanvasElement(document) {
  return document.getElementById('dungeonCanvas');
}

export function getDungeonCanvasRect(document) {
  return readCanvasRect(getDungeonCanvasElement(document));
}
import { readCanvasRect } from './canvas-rect-batch.js';
