import { burnWoodenScrolls } from '../features/inventory/scroll-burning.js';
import { getLocalActor } from './actor-directory.js';

const localAdapters = new WeakMap();

function localScrollBurningEffects(runtime) {
  if (!localAdapters.has(runtime)) {
    localAdapters.set(runtime, {
      getScrollType: () => runtime.types.卷轴类,
      getWoodMaterial: () => runtime.data.材质.木质,
      getItemName: (_actor, item) => item.获取名称,
      getNotify: () => runtime.rules.notifications.显示通知,
      getDestroy: () => runtime.rules.inventory.处理销毁物品,
      getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
      getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
    });
  }
  return localAdapters.get(runtime);
}

export function burnLocalPlayerWoodenScrolls(runtime) {
  return burnWoodenScrolls(getLocalActor(runtime), localScrollBurningEffects(runtime));
}
