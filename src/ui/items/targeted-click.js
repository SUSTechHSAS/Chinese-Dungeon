import { projectCanvasCell } from '../input/cell-projection.js';
import { markTargetHandler } from './target-indicator.js';

export function createTargetedItemClick(scope, handleTarget) {
  return markTargetHandler((clientX, clientY) => {
    scope.check();
    const { x, y } = projectCanvasCell(scope.ports.view, clientX, clientY);
    scope.check();
    return handleTarget(scope, x, y);
  }, scope.item);
}
