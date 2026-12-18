import { destroyPlayerItem } from '../features/inventory/actor-items.js';
import { getItemOwner, releaseItemContext } from '../features/items/ownership.js';
import { getWorldActorPet, isSupportedWorldActorPet } from './world-actor-pets.js';
import { carriedPetBundle, withPetInventoryOperationLock } from './world-actor-pet-items.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { itemDomainsFor, isWorldActor } from './actor-rules.js';
import { getLocalActor } from './actor-directory.js';

/** Destroying a pet does not destroy its equipment. Return the real items visibly, or refuse
 * before the native destruction when there is insufficient backpack space for that return.
 */
export function destroyActorPetBundle(runtime, actor, id, direct, effects) {
  const pet = actor.inventory.get(id);
  if (!isSupportedWorldActorPet(runtime, pet)) return destroyPlayerItem(actor, id, direct, effects);
  const entries = carriedPetBundle(actor, pet),
    record = getWorldActorPet(runtime, pet);
  if (!entries || record?.frame) return false;
  const inventory = actor.inventory,
    equipment = actor.equipment,
    data = pet.自定义数据;
  if (
    [...inventory.values()].filter((item) => !item.是否隐藏).length + entries.length - 2 >
    actor.inventoryCapacity
  )
    return false;
  const world = runtime.state.world,
    attributes = actor.attributes;
  const current = () =>
    runtime.state.world === world &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    actor.attributes === attributes &&
    pet.自定义数据 === data &&
    (actor === getLocalActor(runtime) || isWorldActor(runtime, actor));
  return withPetInventoryOperationLock(pet, () => {
    let retired = false;
    try {
      const result = destroyPlayerItem(actor, id, direct, {
        ...effects,
        getDestroyItem(selected, item) {
          const method = effects.getDestroyItem(selected, item);
          return function (...args) {
            if (!current()) return false;
            record?.retire(true);
            retired = true;
            return Reflect.apply(method, this, args);
          };
        },
      });
      if (!current()) return false;
      if (inventory.get(id) !== pet && pet.唯一标识 === null) {
        for (const item of entries.slice(1))
          if (inventory.get(item.唯一标识) === item && (!getItemOwner(item) || getItemOwner(item) === actor))
            item.是否隐藏 = false;
        releaseItemContext(pet, actor);
        effects.getRefreshInventory(actor).call(void 0);
        effects.getRefreshEquipment(actor).call(void 0);
      }
      return result;
    } finally {
      if (
        retired &&
        record &&
        current() &&
        inventory.get(id) === pet &&
        pet.唯一标识 === id &&
        getItemOwner(pet) === actor
      ) {
        releaseItemContext(pet, actor);
        adoptWorldActorItem(runtime, actor, pet, itemDomainsFor(runtime, actor));
      }
    }
  });
}
