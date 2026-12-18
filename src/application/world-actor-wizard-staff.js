import { callWeaponPort, invokeWeaponEffect, invokeWeaponMethod } from '../features/combat/weapon-calls.js';
import { createWorldActorWeaponWorkflow } from './world-actor-weapon-workflow.js';

/** Four complete native path modes, with the wielder's navigation and ordinary weapon damage. */
export function createWorldWizardStaffPorts(runtime, execution) {
  const { scope, lifetime } = createWorldActorWeaponWorkflow(runtime, execution);
  const { actor, item, ports } = scope;
  const call = (name, ...args) => invokeWeaponEffect(scope, callWeaponPort(scope, ports, name), args);
  const selected = (owner, name) => {
    scope.check();
    if (owner !== actor) throw new TypeError('Wizard staff requires its weapon actor');
    return callWeaponPort(scope, ports, name);
  };
  return {
    actor,
    scope,
    canStart(user) {
      scope.requireAvailable();
      if (user !== actor.position) throw new TypeError('Wizard staff origin must belong to its actor');
      const range = item.自定义数据.get('攻击范围');
      const basePower = item.自定义数据.get('基础攻击力');
      const power = callWeaponPort(scope, ports, 'getWeaponAttackPower', [item]);
      return (
        item.堆叠数量 > 0 &&
        Number.isFinite(range) &&
        range > 0 &&
        Number.isFinite(basePower) &&
        basePower >= 0 &&
        Number.isFinite(power) &&
        power > 0 &&
        callWeaponPort(scope, ports, 'getFinalWeaponAttackRange', [item]) > 0
      );
    },
    world: {
      get dungeon() {
        scope.check();
        return lifetime.dungeon;
      },
    },
    data: { monsterCellType: runtime.data.单元格类型.怪物, activeMonsterState: runtime.data.怪物状态.活跃 },
    effects: {
      random() {
        scope.requireAvailable();
        return call('getRandom');
      },
      canMove: (...args) => call('getCanStep', ...args),
      planCellEffects: (...args) => call('getCellEffect', ...args),
      refreshEquipment: () => call('getRefreshEquipment'),
      getDestroyItem: (owner) => selected(owner, 'getDestroyItem'),
      getNotify: (owner) => selected(owner, 'getNotify'),
      invokeWizardAttack(method, user) {
        scope.requireAvailable();
        return invokeWeaponMethod(scope, item, method, [user]);
      },
    },
  };
}
