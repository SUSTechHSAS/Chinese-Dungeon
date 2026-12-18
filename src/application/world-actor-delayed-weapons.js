import { getItemOwner, resolveItemDomain } from '../features/items/ownership.js';
import { callWeaponPort, invokeWeaponEffect } from '../features/combat/weapon-calls.js';
import {
  availableRocketAmmo,
  configureRocketProjectile,
  reserveRocketAmmo,
} from '../features/combat/rocket-projectile.js';
import { createWorldActorProjectileContext } from './world-actor-projectiles.js';
import {
  isCurrentWorldActorWeaponBinding,
  scheduleWorldActorWeaponWork,
  trackWorldActorWeaponWork,
} from './world-actor-weapons.js';
import { boundWorldWeaponRange } from './world-actor-targeting.js';

/** A native chain can revisit a weapon after its first branch wears it out. Preserve only the
 * original empty/cooldown no-op; a detached weapon must still pass executionFor to start work.
 */
export function isCompletedWorldActorDelayedContinuation(runtime, execution) {
  const { actor, item, ports } = execution;
  execution.check();
  if (actor.inventory.get(item.唯一标识) === item) return false;
  if (!isCurrentWorldActorWeaponBinding(runtime, actor, item, ports))
    throw new TypeError('Delayed weapon requires its current registered binding');
  const completed = item.堆叠数量 <= 0 || item.自定义数据.get('冷却剩余') > 0;
  execution.check();
  if (!isCurrentWorldActorWeaponBinding(runtime, actor, item, ports))
    throw new TypeError('Delayed weapon requires its current registered binding');
  return completed;
}

function executionFor(runtime, execution) {
  const { actor, item, ports } = execution;
  if (
    !isCurrentWorldActorWeaponBinding(runtime, actor, item, ports) ||
    actor.inventory.get(item.唯一标识) !== item
  )
    throw new TypeError('Delayed weapon requires its current registered binding');
  const projectile = createWorldActorProjectileContext(runtime, actor);
  const inventory = actor.inventory;
  const data = item.自定义数据;
  const scope = Object.freeze({
    ...execution,
    check(target) {
      execution.check(target);
      projectile.check();
      if (
        getItemOwner(item) !== actor ||
        actor.inventory !== inventory ||
        item.自定义数据 !== data ||
        resolveItemDomain(item, 'weapon', () => null)?.ports !== ports
      )
        throw new TypeError('Delayed weapon execution lifetime changed');
    },
  });
  scope.check();
  return { scope, projectile };
}

export function createWorldMeteorStaffPorts(runtime, execution) {
  const { scope, projectile } = executionFor(runtime, execution);
  const { actor, item, ports: weapon } = scope;
  const call = (name, ...args) => invokeWeaponEffect(scope, callWeaponPort(scope, weapon, name), args);
  return {
    actor,
    scope,
    world: {
      get dungeon() {
        scope.check();
        return projectile.dungeon;
      },
      get dungeonSize() {
        scope.check();
        return runtime.state.world.地牢大小;
      },
    },
    data: {
      get activeMonsterState() {
        return runtime.data.怪物状态.活跃;
      },
      get bombBackgroundTypes() {
        return [runtime.data.单元格类型.房间, runtime.data.单元格类型.走廊];
      },
    },
    boundCount: (value) => (Number.isSafeInteger(value) && value > 0 ? Math.min(value, 32) : 0),
    boundRange: (value) => boundWorldWeaponRange(runtime, value),
    effects: {
      checkLineOfSight: (...args) => call('getLineOfSight', ...args),
      notify: (...args) => call('getNotify', ...args),
      refreshEquipment: () => call('getRefreshEquipment'),
      getDestroyItem(selected) {
        scope.check();
        if (selected !== actor) throw new TypeError('Meteor settlement requires its actor');
        return callWeaponPort(scope, weapon, 'getDestroyItem');
      },
      setTimeout(callback, delay) {
        scope.check();
        return scheduleWorldActorWeaponWork(
          item,
          projectile.domains.weapon.getSetTimeout(),
          () => {
            if (projectile.current()) return callback();
          },
          delay,
        );
      },
    },
    types: {
      createBomb(configuration) {
        projectile.check();
        return projectile.bind(new runtime.types.炸弹(configuration));
      },
    },
  };
}

function nativeAmmo(runtime, ammo) {
  return ['炸弹', '药水弹'].some((name) => Object.getPrototypeOf(ammo) === runtime.types[name]?.prototype);
}

export function createWorldRocketLauncherScope(runtime, execution) {
  const { scope, projectile: lifetime } = executionFor(runtime, execution);
  const { item, actor, ports } = scope;
  const extendedPorts = {
    ...ports,
    canUseAmmo: (ammo) => nativeAmmo(runtime, ammo) && availableRocketAmmo(ammo) > 0,
    scheduleProjectile(ammo, placement, delay) {
      scope.check(ammo);
      const inventory = actor.inventory;
      const data = ammo.自定义数据;
      const owner = getItemOwner(ammo);
      if (inventory.get(ammo.唯一标识) !== ammo || !nativeAmmo(runtime, ammo)) return false;
      const clone = invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getCloneItem'), [ammo], ammo);
      if (!configureRocketProjectile(clone, item.强化)) return false;
      lifetime.bind(clone);
      scope.check(ammo);
      const release = reserveRocketAmmo(ammo);
      if (!release) return false;
      const finishAmmo = trackWorldActorWeaponWork(ammo);
      const finish = () => {
        release();
        finishAmmo();
      };
      const current = () =>
        lifetime.current() &&
        actor.inventory === inventory &&
        inventory.get(ammo.唯一标识) === ammo &&
        ammo.自定义数据 === data &&
        getItemOwner(ammo) === owner &&
        ammo.堆叠数量 > 0 &&
        !ammo.是否隐藏;
      const { x, y } = placement;
      try {
        scheduleWorldActorWeaponWork(
          item,
          lifetime.domains.weapon.getSetTimeout(),
          () => {
            try {
              if (!current()) return;
              const available = ports.getPositionAvailable();
              if (!current() || !Reflect.apply(available, undefined, [x, y, false]) || !current()) return;
              const place = ports.getPlaceItem();
              if (!current() || !Reflect.apply(place, undefined, [clone, x, y])) return;
              // A placement callback must not spend an item that it removed or handed away.
              if (!current()) {
                const cell = lifetime.dungeon[y]?.[x];
                if (cell?.关联物品 === clone) {
                  cell.关联物品 = null;
                  if (cell.类型 === runtime.data.单元格类型.物品) cell.类型 = null;
                }
                return;
              }
              if (ammo.堆叠数量 > 1) ammo.堆叠数量--;
              else ports.getDestroyItem()(ammo.唯一标识, true);
              lifetime.check();
              ports.getRefreshInventory()();
              lifetime.check();
              ports.getWorldTimers().push(clone);
              ports.getNotify()(`发射了 ${clone.名称}！`, '成功');
            } finally {
              finish();
            }
          },
          delay,
        );
      } catch (error) {
        finish();
        throw error;
      }
      return true;
    },
  };
  return Object.freeze({ ...scope, ports: extendedPorts });
}
