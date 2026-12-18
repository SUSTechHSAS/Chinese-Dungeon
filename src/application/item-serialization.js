import { serializeItem } from '../features/persistence/items.js';

/** Assemble this runtime's live type, world, console and nested item-codec capabilities. */
export function serializeItemForRuntime(runtime, item) {
  return serializeItem(item, {
    get types() {
      return runtime.types;
    },
    get world() {
      return runtime.state.world;
    },
    get console() {
      return runtime.platform.console;
    },
    get serializeItem() {
      return runtime.rules.persistence.序列化物品;
    },
  });
}
