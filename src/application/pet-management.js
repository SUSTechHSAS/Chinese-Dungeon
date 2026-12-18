import { resolveItemDomain } from '../features/items/ownership.js';
import { closePetManagement, refreshPetSkills } from './pet-view.js';
import { getLocalActor } from './actor-directory.js';

const localScopes = new WeakMap();

function localPetManagement(runtime) {
  if (!localScopes.has(runtime)) {
    const types = {};
    for (const name of ['武器类', '防御装备类', '时间卷轴', '恢复之心饰品', '博士之卷饰品', '飞毛腿饰品'])
      Object.defineProperty(types, name, { get: () => runtime.types[name] });
    localScopes.set(runtime, {
      actor: getLocalActor(runtime),
      ports: {
        world: {
          get floor() {
            return runtime.state.world.当前层数;
          },
        },
        types,
        effects: {
          getCollect: () => runtime.rules.inventory.尝试收集物品,
          getFindPlacement: () => runtime.rules.generation.寻找可放置位置,
          getCloseManagement: (actor) => (pet) => closePetManagement(runtime, actor, pet),
          getRefreshSkills: (actor) => (pet) => refreshPetSkills(runtime, actor, pet),
          getRandom: () => runtime.state.game.prng,
          getNotify: () => runtime.rules.notifications.显示通知,
          getLog: () => runtime.rules.notifications.添加日志,
          getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
          getDeductGold: () => runtime.rules.reforging.扣除金币,
          getUsePet: (_actor, pet) => pet.使用,
          getRefreshPet: (_actor, pet) => pet.更新宠物管理窗口,
          getUnequipPet: (_actor, pet) => pet.卸下装备,
          getItemName: (_actor, item) => item.获取名称,
          getUnequipPlayerSlot: () => runtime.rules.equipment.卸下装备槽物品,
        },
      },
    });
  }
  return localScopes.get(runtime);
}

/** Local compatibility only; already-owned pets must supply their own complete management ports. */
export function resolvePetManagementContext(pet, runtime) {
  return resolveItemDomain(pet, 'petManagement', () => localPetManagement(runtime));
}
