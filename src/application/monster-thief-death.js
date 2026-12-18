import { settleThiefDeath } from '../features/monsters/thief-death.js';
import { getLocalActor } from './actor-directory.js';

const localScopes = new WeakMap();

/** World drops are shared; failed weapon drops return only to this runtime's local inventory. */
export function getLocalMonsterThiefDeathPorts(runtime, actor) {
  const local = getLocalActor(runtime);
  if (actor !== local) throw new TypeError('Thief death settlement requires this runtime local actor');
  if (!localScopes.has(runtime)) {
    const check = (selectedActor) => {
      if (selectedActor !== local) throw new TypeError('Thief death actor does not match this runtime');
    };
    localScopes.set(runtime, {
      actor: local,
      types: {
        getGoldType(selectedActor) {
          check(selectedActor);
          return runtime.types.金币;
        },
      },
      effects: {
        getPlaceItem(selectedActor) {
          check(selectedActor);
          return runtime.rules.placement.放置物品到单元格;
        },
        getLog(selectedActor) {
          check(selectedActor);
          return runtime.rules.notifications.添加日志;
        },
        getCollectItem(selectedActor) {
          check(selectedActor);
          return runtime.rules.inventory.尝试收集物品;
        },
        getRefreshInventory(selectedActor) {
          check(selectedActor);
          return runtime.rules.inventory.更新背包显示;
        },
      },
    });
  }
  return localScopes.get(runtime);
}

export function settleLocalThiefDeathForRuntime(runtime, monster, originalHealth) {
  const actor = getLocalActor(runtime);
  return settleThiefDeath(actor, monster, originalHealth, getLocalMonsterThiefDeathPorts(runtime, actor));
}
