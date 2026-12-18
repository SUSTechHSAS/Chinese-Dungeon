import { runActorInventoryOperation } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { assertRuleActor, isWorldActor } from './actor-rules.js';
import { assertItemOwner, getItemOwner } from '../features/items/ownership.js';
import { resolveWeaponScope } from './weapon-domain.js';
import {
  createWorldMeteorStaffPorts,
  isCompletedWorldActorDelayedContinuation,
} from './world-actor-delayed-weapons.js';
import { attackWithWizardStaff, useMeteorStaff, useWizardStaff } from '../features/items/mage-staves.js';
import { createWorldWizardStaffPorts } from './world-actor-wizard-staff.js';

const localPorts = new WeakMap();

export function getWizardStaffPorts(runtime, actor, item) {
  assertRuleActor(runtime, actor, 'Wizard staff');
  assertItemOwner(actor, item);
  if (!isWorldActor(runtime, actor)) return getLocalMageStaffPorts(runtime);
  const scope = resolveWeaponScope(item, runtime);
  if (scope.actor !== actor) throw new TypeError('Wizard staff requires its owned actor scope');
  return createWorldWizardStaffPorts(runtime, scope);
}

export function useWizardStaffWithScope(runtime, scope, targets, paths, user) {
  const ports = isWorldActor(runtime, scope.actor)
    ? createWorldWizardStaffPorts(runtime, scope)
    : getWizardStaffPorts(runtime, scope.actor, scope.item);
  return useWizardStaff(scope.actor, scope.item, targets, paths, user ?? scope.actor.position, ports);
}

export function attackWithWizardStaffScope(runtime, scope, user) {
  const ports = isWorldActor(runtime, scope.actor)
    ? createWorldWizardStaffPorts(runtime, scope)
    : getWizardStaffPorts(runtime, scope.actor, scope.item);
  return attackWithWizardStaff(scope.actor, scope.item, user ?? scope.actor.position, ports);
}

export function getMeteorStaffPorts(runtime, actor, item) {
  assertRuleActor(runtime, actor, 'Meteor staff');
  assertItemOwner(actor, item);
  if (!isWorldActor(runtime, actor)) return getLocalMageStaffPorts(runtime);
  const scope = resolveWeaponScope(item, runtime);
  if (scope.actor !== actor || getItemOwner(item) !== actor)
    throw new TypeError('Meteor staff requires its owned actor scope');
  return createWorldMeteorStaffPorts(runtime, scope);
}

export function useMeteorStaffWithScope(runtime, scope, targets, paths, user) {
  const worldActor = isWorldActor(runtime, scope.actor);
  if (worldActor && isCompletedWorldActorDelayedContinuation(runtime, scope)) return false;
  const ports = worldActor
    ? createWorldMeteorStaffPorts(runtime, scope)
    : getMeteorStaffPorts(runtime, scope.actor, scope.item);
  return useMeteorStaff(scope.actor, scope.item, targets, paths, user ?? scope.actor.position, ports);
}

/** Local-only world and actor capabilities for the wizard and meteor staves. */
export function getLocalMageStaffPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const requireActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Mage staff requires this runtime local actor');
    };
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['dungeonSize', '地牢大小'],
    ])
      Object.defineProperty(world, name, {
        get: () => runtime.state.world[key],
      });
    const data = {
      get monsterCellType() {
        return runtime.data.单元格类型.怪物;
      },
      get activeMonsterState() {
        return runtime.data.怪物状态.活跃;
      },
      get bombBackgroundTypes() {
        return [runtime.data.单元格类型.房间, runtime.data.单元格类型.走廊];
      },
    };
    const effects = {
      random: () => runtime.state.game.prng.call(void 0),
      canMove: (...args) => runtime.rules.movement.检查移动可行性.call(void 0, ...args),
      checkLineOfSight: (...args) => runtime.rules.pathfinding.检查视线.call(void 0, ...args),
      planCellEffects: (...args) => runtime.rules.effects.计划显示格子特效.call(void 0, ...args),
      notify: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
      refreshEquipment: () => runtime.rules.equipment.更新装备显示.call(void 0),
      setTimeout: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
      getNotify: (selectedActor) => (requireActor(selectedActor), runtime.rules.notifications.显示通知),
      getDestroyItem: (selectedActor) => {
        requireActor(selectedActor);
        return (id, direct) => {
          requireActor(selectedActor);
          return runActorInventoryOperation(runtime, selectedActor, 'destroyItem', id, direct);
        };
      },
      isBuiltInWizardAttack: (item, method) => {
        const Type = runtime.types.魔法师法杖;
        return typeof Type === 'function' && item instanceof Type && method === Type.prototype.普通攻击;
      },
    };
    const types = {
      createBomb: (configuration) => new runtime.types.炸弹(configuration),
    };
    localPorts.set(runtime, { actor, world, data, effects, types });
  }
  return localPorts.get(runtime);
}
