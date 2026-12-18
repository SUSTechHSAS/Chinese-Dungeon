import { deductInventoryGold } from '../features/inventory/currency.js';
import { callWeaponPort, invokeWeaponMethod } from '../features/combat/weapon-calls.js';
import { createWorldActorWeaponWorkflow } from './world-actor-weapon-workflow.js';

/** A coin pistol uses the native base weapon, but payment, origin and observers are private. */
export function createWorldCoinPistolScope(runtime, execution) {
  const { scope, lifetime } = createWorldActorWeaponWorkflow(runtime, execution);
  const { actor, item, ports: weapon } = scope;
  const selected = (owner, name) => {
    scope.check();
    if (owner !== actor) throw new TypeError('Coin pistol requires its weapon actor');
    return callWeaponPort(scope, weapon, name);
  };
  return Object.freeze({
    ...scope,
    ports: {
      types: {
        get pet() {
          return runtime.types.宠物;
        },
        get gold() {
          return runtime.types.金币;
        },
      },
      world: {
        get dungeon() {
          scope.check();
          return lifetime.dungeon;
        },
        get cellTypes() {
          return runtime.data.单元格类型;
        },
        get monsterStates() {
          return runtime.data.怪物状态;
        },
      },
      canAttackTarget: (target) => callWeaponPort(scope, weapon, 'canAttackTarget', [target], target),
      canBeginUse() {
        scope.check();
        if (scope.isRetired()) return false;
        if (item.堆叠数量 <= 0 || item.自定义数据.get('冷却剩余') > 0 || item.自定义数据.get('静默回合') > 0)
          return false;
        scope.requireAvailable();
        const cost = item.自定义数据.get('金币消耗');
        if (!Number.isSafeInteger(cost) || cost < 0) return false;
        for (const coin of actor.inventory.values()) {
          scope.check(coin);
          if (
            coin instanceof runtime.types.金币 &&
            (!Number.isSafeInteger(coin.堆叠数量) || coin.堆叠数量 < 0)
          )
            return false;
        }
        return true;
      },
      invokeBaseUse(method, target) {
        scope.requireAvailable();
        // Native pistol omits the caller in single player. An owned base hit must instead carry
        // this wielder's body before a monster's default "玩家" source can resolve to the local one.
        return invokeWeaponMethod(scope, item, method, [[target], undefined, actor.position], target);
      },
      effects: {
        getMethod(owner, receiver, name) {
          scope.check(receiver);
          if (owner !== actor) throw new TypeError('Coin pistol method requires its actor');
          return receiver[name];
        },
        getNotify: (owner) => selected(owner, 'getNotify'),
        getDeductGold(owner) {
          scope.check();
          if (owner !== actor) throw new TypeError('Coin pistol payment requires its actor');
          return (amount) => {
            scope.requireAvailable();
            if (!Number.isSafeInteger(amount) || amount < 0) return false;
            return deductInventoryGold(
              actor,
              amount,
              () => runtime.types.金币,
              (target) => scope.check(target),
            );
          };
        },
        getRefreshInventory: (owner) => selected(owner, 'getRefreshInventory'),
        getCellEffect: (owner) => selected(owner, 'getCellEffect'),
        getCanStep: (owner) => selected(owner, 'getCanStep'),
        getStraightPath: (owner) => selected(owner, 'getStraightPath'),
      },
    },
  });
}
