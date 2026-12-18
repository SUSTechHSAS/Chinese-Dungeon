import { getLocalActor } from './actor-directory.js';

const localContexts = new WeakMap();

function lastPlacedPorts(runtime) {
  const result = {};
  for (const [name, domain, key] of [
    ['conveyor', 'world', '上次放置的传送带'],
    ['pulser', 'world', '上次放置的开关脉冲器'],
    ['gasTrap', 'game', '上次放置的隐形毒气陷阱'],
    ['arrow', 'game', '上次放置的箭头'],
  ])
    Object.defineProperty(result, name, {
      get: () => runtime.state[domain][key],
      set: (value) => {
        runtime.state[domain][key] = value;
      },
    });
  return result;
}

/** Shared local identity and live editor bindings; feature adapters add only their own capabilities. */
export function getLocalEditorContext(runtime) {
  if (!localContexts.has(runtime))
    localContexts.set(runtime, {
      actor: getLocalActor(runtime),
      get document() {
        return runtime.platform.document;
      },
      get events() {
        return runtime.dom;
      },
      get world() {
        return runtime.state.world;
      },
      get editor() {
        return runtime.state.editor.编辑器状态;
      },
      get data() {
        return runtime.data;
      },
      get types() {
        return runtime.types;
      },
      get icons() {
        return runtime.state.render.图标映射;
      },
      get constructors() {
        return runtime.registry.constructors;
      },
      lastPlaced: lastPlacedPorts(runtime),
    });
  return localContexts.get(runtime);
}
