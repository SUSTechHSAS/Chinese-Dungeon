import { createBaseItemDisplayElement } from '../ui/items/item-display-element.js';

function createPorts(runtime) {
  return {
    get document() {
      return runtime.platform.document;
    },
    get getIconHTML() {
      return runtime.rules.icons.getIconHTML;
    },
    get materialBadgeMap() {
      return runtime.data.材质角标映射;
    },
    get gameState() {
      return runtime.state.game.游戏状态;
    },
    get gameSettings() {
      return runtime.state.game.游戏设置;
    },
  };
}

export function createItemDisplayElementForRuntime(runtime, item, purpose) {
  return createBaseItemDisplayElement(item, purpose, createPorts(runtime));
}
