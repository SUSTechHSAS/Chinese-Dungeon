import { bindWorldMapControl, createWorldMapControlElementPorts } from '../ui/world-map/control-events.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    ...createWorldMapControlElementPorts(() => runtime.platform.document),
    getRule(name) {
      return runtime.rules.worldMap[name];
    },
    on(target, type, listener, options) {
      return runtime.dom.on(target, type, listener, options);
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

export function bindWorldMapControlWithRuntime(runtime, control) {
  return bindWorldMapControl(getPorts(runtime), control);
}
