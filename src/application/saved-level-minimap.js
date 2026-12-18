import { drawSavedLevelMinimap } from '../features/rendering/minimap.js';
import { getSavedLevelMinimapCanvas } from '../ui/rendering/minimap-canvas.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    portsByRuntime.set(runtime, {
      data: {
        get corridorCellType() {
          return runtime.data.单元格类型.走廊;
        },
      },
      ui: {
        getCanvas: (canvasId) => getSavedLevelMinimapCanvas(runtime.platform.document, canvasId),
      },
    });
  }
  return portsByRuntime.get(runtime);
}

export function drawSavedLevelMinimapWithRuntime(runtime, levelData, canvasId) {
  return drawSavedLevelMinimap(levelData, canvasId, getPorts(runtime));
}
