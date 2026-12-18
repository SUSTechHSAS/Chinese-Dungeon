import { forwardMouseEvent, forwardTouchEvent } from '../ui/editor/input-events.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getCanvasEventHandler() {
      return runtime.rules.editorInput.编辑器画布事件处理;
    },
    invoke(rule, args) {
      return Reflect.apply(rule, undefined, args);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function forwardEditorMouseEventWithRuntime(runtime, event, phase) {
  return forwardMouseEvent(getPorts(runtime), event, phase);
}

export function forwardEditorTouchEventWithRuntime(runtime, event, phase, collection) {
  return forwardTouchEvent(getPorts(runtime), event, phase, collection);
}
