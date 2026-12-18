import { initializeCanvas } from '../features/rendering/canvas-setup.js';

const portsByRuntime = new WeakMap();

function getCanvasSetupPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    portsByRuntime.set(runtime, {
      get window() {
        return runtime.platform.window;
      },
      get document() {
        return runtime.platform.document;
      },
      get render() {
        return runtime.state.render;
      },
      get game() {
        return runtime.state.game;
      },
      get view() {
        return runtime.view;
      },
      get world() {
        return runtime.state.world;
      },
      get data() {
        return runtime.data;
      },
    });
  }
  return portsByRuntime.get(runtime);
}

export function initializeCanvasWithRuntime(runtime) {
  return initializeCanvas(getCanvasSetupPorts(runtime));
}
