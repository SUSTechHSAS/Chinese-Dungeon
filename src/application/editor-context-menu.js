import { handleEditorContextMenu } from '../ui/editor/context-menu.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getCanvasRect() {
      return runtime.view.canvas.getBoundingClientRect();
    },
    getCameraX() {
      return runtime.state.render.当前相机X;
    },
    getCameraY() {
      return runtime.state.render.当前相机Y;
    },
    getCellSize() {
      return runtime.state.game.单元格大小;
    },
    getDungeonSize() {
      return runtime.state.world.地牢大小;
    },
    getCell(y, x) {
      return runtime.state.world.地牢[y][x];
    },
    getOpenPropertyEditor() {
      return runtime.rules.editorProperties.打开属性编辑器;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function handleEditorContextMenuWithRuntime(runtime, event) {
  return handleEditorContextMenu(event, getPorts(runtime));
}
