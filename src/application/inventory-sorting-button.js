import { bindInventorySortingButton, getInventorySortingButton } from '../ui/inventory/sorting-button.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getButton: () => getInventorySortingButton(runtime.platform.document),
    on: (target, type, listener) => runtime.dom.on(target, type, listener),
    getGameState: () => runtime.state.game.游戏状态,
    sort: () => Reflect.apply(runtime.rules.inventory.整理背包, runtime.compat.thisValue(undefined), []),
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function bindInventorySortingButtonWithRuntime(runtime) {
  return bindInventorySortingButton(getPorts(runtime));
}
