import { unequipPlayerItem } from '../features/inventory/equipment-state.js';
import { releaseItemContext } from '../features/items/ownership.js';
import { removeMerchant } from '../features/world/merchant-presence.js';
import { callWeaponPort, invokeWeaponEffect } from '../features/combat/weapon-calls.js';
import { createWorldActorWeaponWorkflow } from './world-actor-weapon-workflow.js';

export function createWorldThiefHandPorts(runtime, execution, assemble) {
  const { scope, lifetime } = createWorldActorWeaponWorkflow(runtime, execution);
  const { actor, item, ports: weapon } = scope;
  const requireActor = (owner) => {
    scope.check();
    if (owner !== actor) throw new TypeError('Thief hand requires its weapon actor');
  };
  const selected = (owner, name, ...args) => (requireActor(owner), callWeaponPort(scope, weapon, name, args));
  const invoke = (owner, name, ...args) => invokeWeaponEffect(scope, selected(owner, name), args);
  return assemble(runtime, actor, {
    scope,
    canStart() {
      scope.requireAvailable();
      const cost = item.自定义数据.get('能量消耗');
      const maximum = callWeaponPort(scope, weapon, 'getInitialEnergy');
      const range = item.自定义数据.get('攻击范围');
      return (
        item.堆叠数量 > 0 &&
        Number.isFinite(cost) &&
        cost >= 0 &&
        Number.isFinite(maximum) &&
        maximum > 0 &&
        Number.isFinite(actor.attributes.当前能量值) &&
        Number.isFinite(range) &&
        range > 0 &&
        callWeaponPort(scope, weapon, 'getFinalWeaponAttackRange', [item]) > 0 &&
        ['怪物偷窃成功率', '商人偷窃成功率'].every((key) => {
          const chance = item.自定义数据.get(key);
          return Number.isFinite(chance) && chance >= 0 && chance <= 1;
        })
      );
    },
    canStealTarget(target) {
      scope.check(target);
      return (
        !(target instanceof runtime.types.怪物) ||
        callWeaponPort(scope, weapon, 'canAttackTarget', [target], target)
      );
    },
    world: {
      getCell: (owner, y, x) => (requireActor(owner), lifetime.dungeon[y]?.[x]),
      quickLine: (owner, ...args) => invoke(owner, 'getQuickLine', ...args),
      removeMerchant(owner, merchant, manner) {
        requireActor(owner);
        return removeMerchant(merchant, manner, {
          world: { getCell: (y, x) => (scope.check(), lifetime.dungeon[y]?.[x]) },
          data: { itemCellType: runtime.data.单元格类型.物品 },
          effects: { getLog: () => selected(owner, 'getLog'), getDraw: () => selected(owner, 'getDraw') },
        });
      },
    },
    types: { statusEffect: (owner) => (requireActor(owner), lifetime.createStatusType()) },
    effects: {
      getSpendEnergy: (owner) => (requireActor(owner), selected(owner, 'getSpendEnergy')),
      getRandom: (owner) => selected(owner, 'getRandom'),
      getNotify: (owner) => selected(owner, 'getNotify'),
      getLog: (owner) => selected(owner, 'getLog'),
      getRefreshEquipment: (owner) => selected(owner, 'getRefreshEquipment'),
      getRefreshInventory: (owner) => selected(owner, 'getRefreshInventory'),
      getDestroyItem: (owner) => selected(owner, 'getDestroyItem'),
      getCollectItem: (owner) => selected(owner, 'getCollectItem'),
      getUnequipItem: (owner) => (stolen) => {
        requireActor(owner);
        scope.check(stolen);
        return unequipPlayerItem(owner, stolen);
      },
      releaseStolenItem(owner, stolen) {
        requireActor(owner);
        if (owner.inventory.get(stolen.唯一标识) !== stolen) releaseItemContext(stolen, owner);
      },
      getCreateFireItem: (owner) => (configuration) => {
        requireActor(owner);
        return lifetime.createFire(configuration);
      },
      getMonsterDamage: (owner, monster) => selected(owner, 'getTargetDamage', monster),
    },
  });
}
