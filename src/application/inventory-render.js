import { renderInventory } from '../ui/inventory/inventory-view.js';
import { getLocalActor } from './actor-directory.js';

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Inventory rendering requires an explicit actor');
  const localActor = getLocalActor(runtime);
  if (actor !== localActor)
    throw new TypeError('Inventory rendering only has the existing local-player capability');
  return localActor;
}

function createView(runtime, actor) {
  return {
    get document() {
      return runtime.platform.document;
    },
    state: {
      get gameState() {
        return runtime.state.game.游戏状态;
      },
      get baseRenderer() {
        return runtime.types?.物品?.prototype.生成显示元素;
      },
      get iconSettings() {
        return runtime.state.game.游戏设置;
      },
      get terminalMode() {
        return runtime.state.game.命令行模式开启;
      },
      get capacity() {
        return actor.inventoryCapacity;
      },
      get inventory() {
        return actor.inventory;
      },
    },
    effects: {
      get events() {
        return runtime.dom;
      },
      get requestFrame() {
        return runtime.platform.requestAnimationFrame;
      },
    },
  };
}

export function renderInventoryForRuntime(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  return renderInventory(createView(runtime, localActor));
}

/** Legacy no-actor refresh selects only this runtime's local actor. */
export function renderLocalInventory(runtime) {
  return renderInventoryForRuntime(runtime, getLocalActor(runtime));
}
