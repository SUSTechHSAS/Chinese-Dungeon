import { bindEditorButton } from '../ui/main-menu-events.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    get editorButton() {
      return runtime.view.地图编辑器按钮;
    },
    on(target, type, listener, options) {
      return runtime.dom.on(target, type, listener, options);
    },
    enterEditor() {
      const rule = runtime.rules.editor.进入地图编辑器;
      return Reflect.apply(rule, undefined, []);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function bindEditorButtonWithRuntime(runtime) {
  return bindEditorButton(getPorts(runtime));
}
