import { closePropertyEditor } from '../features/editor/close-property-editor.js';
import { getPropertyEditorOverlayElement, hidePropertyEditorOverlay } from '../ui/editor/property-overlay.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    hideOverlay() {
      hidePropertyEditorOverlay(getPropertyEditorOverlayElement(runtime.platform.document));
    },
    clearSelectedInstance() {
      runtime.state.editor.编辑器状态.选中实例 = null;
    },
    getDrawMinimap() {
      return runtime.rules.minimap.绘制小地图;
    },
    getSchedule() {
      return runtime.platform.setTimeout;
    },
    getRender() {
      return runtime.rules.renderer.绘制;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function closePropertyEditorWithRuntime(runtime) {
  return closePropertyEditor(getPorts(runtime));
}
