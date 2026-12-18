import { isCurrentWorldActorWeaponBinding, isRetiredWorldActorWeapon } from './world-actor-weapons.js';
import { createWorldActorProjectileContext } from './world-actor-projectiles.js';

/** Utility weapons retain the same binding and private-state generation throughout one native
 * operation. Settlement may remove the exhausted item; starting work may not use a detached one.
 */
export function createWorldActorWeaponWorkflow(runtime, execution) {
  const { actor, item, ports } = execution;
  if (!isCurrentWorldActorWeaponBinding(runtime, actor, item, ports))
    throw new TypeError('Weapon workflow requires its current registered binding');
  const lifetime = createWorldActorProjectileContext(runtime, actor);
  const inventory = actor.inventory;
  const attributes = actor.attributes;
  const data = item.自定义数据;
  const id = item.唯一标识;
  const retired = () => isRetiredWorldActorWeapon(runtime, actor, item, ports);
  const current = () =>
    lifetime.current() &&
    isCurrentWorldActorWeaponBinding(runtime, actor, item, ports) &&
    actor.inventory === inventory &&
    actor.attributes === attributes &&
    item.自定义数据 === data &&
    (item.唯一标识 === id || retired());
  const scope = Object.freeze({
    ...execution,
    isRetired: retired,
    check(target) {
      execution.check(target);
      if (!current()) throw new TypeError('Weapon workflow actor or world lifetime changed');
    },
    requireAvailable() {
      this.check();
      if (id == null || inventory.get(id) !== item)
        throw new TypeError('Weapon workflow requires its inventory item');
    },
  });
  scope.check();
  return { scope, lifetime, current, inventory, attributes, data, id };
}
