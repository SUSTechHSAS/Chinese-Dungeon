import { collectPlayerItem } from '../features/inventory/actor-items.js';
import { getItemOwner } from '../features/items/ownership.js';
import { canEquipPetItem, validatePetEquipmentSlot } from '../features/pets/equipment.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { getWorldActorPet, isSupportedWorldActorPet } from './world-actor-pets.js';
import {
  carriedPetBundle,
  guardPetInventoryEffects,
  isPetInventoryOperationBusy,
  registerPetFusionCollection,
  withPetInventoryOperationLock,
} from './world-actor-pet-items.js';

// This is an inventory lifetime, not a transferable or serializable item flag. Equipment stays
// hidden in the original actor's backpack while the one real pet occupies a fusion slot.
const staged = new WeakMap(),
  restorePlans = new WeakMap();
const actorRoots = ['attributes', 'position', 'inventory', 'equipment', 'activePets', 'petStatuses'];

function idlePet(runtime, actor, pet, execution) {
  return (
    !pet.是否已放置 &&
    !pet.已装备 &&
    !pet.激活中 &&
    !pet.isActive &&
    pet.堆叠数量 === 1 &&
    pet.最大堆叠数量 === 1 &&
    !actor.activePets.includes(pet) &&
    ![...actor.equipment.values()].includes(pet) &&
    getWorldActorPet(runtime, pet) === execution &&
    execution?.actor === actor &&
    execution.current() &&
    !execution.frame &&
    execution.executing.size === 0 &&
    execution.pending.size === 0 &&
    !execution.relocation?.active
  );
}

function currentBundle(record, membership, { indexed = true } = {}) {
  const { runtime, actor, pet, execution } = record;
  const gear = record.entries.slice(1);
  if (
    (indexed ? staged.get(pet) !== record : staged.has(pet)) ||
    runtime.disposed ||
    runtime.state !== record.state ||
    runtime.players !== record.directory ||
    runtime.types !== record.types ||
    // Ordinary movement/floor fields may advance around a held private material. Only a
    // replaced world root or owner graph expires this inventory lease; execution starts fresh
    // from its own current native frame after the pet has returned to the backpack.
    runtime.state.world !== record.world ||
    actor.id !== record.actorId ||
    !(actor === getLocalActor(runtime) || isWorldActor(runtime, actor)) ||
    !actorRoots.every((key, index) => actor[key] === record.actorValues[index]) ||
    pet.自定义数据 !== record.data ||
    record.data.get('装备') !== record.slots ||
    Object.keys(record.slots).length !== record.slotEntries.length ||
    !record.slotEntries.every(([key, item]) => record.slots[key] === item) ||
    !record.entries.every(
      (item, index) => item.唯一标识 === record.ids[index] && getItemOwner(item) === record.owners[index],
    ) ||
    !idlePet(runtime, actor, pet, execution)
  )
    return false;
  const carried = record.inventory.get(record.ids[0]) === pet;
  if (membership === 'carried' ? !carried : membership === 'staged' && record.inventory.has(record.ids[0]))
    return false;
  if (!carried && record.inventory.has(record.ids[0])) return false;
  const entries = carriedPetBundle(actor, pet, { staged: !carried });
  return (
    entries !== null &&
    entries.length === record.entries.length &&
    entries.every((item, index) => item === record.entries[index]) &&
    !record.directory
      .list()
      .some(
        (other) =>
          other !== actor &&
          (record.entries.some((item) => [...other.inventory.values()].includes(item)) ||
            other.activePets.includes(pet) ||
            [...other.inventory.values(), ...other.activePets].some((otherPet) =>
              Object.values(otherPet.自定义数据?.get('装备') ?? {}).some((item) => gear.includes(item)),
            )),
      )
  );
}

function prepareFusionPetRecord(runtime, actor, pet, membership) {
  if (
    staged.has(pet) ||
    !isSupportedWorldActorPet(runtime, pet) ||
    isPetInventoryOperationBusy(pet) ||
    getItemOwner(pet) !== actor ||
    !(actor === getLocalActor(runtime) || isWorldActor(runtime, actor))
  )
    return null;
  const execution = getWorldActorPet(runtime, pet);
  if (!idlePet(runtime, actor, pet, execution) || !(pet.自定义数据 instanceof Map)) return null;
  const entries = carriedPetBundle(actor, pet, { staged: membership === 'staged' }),
    slots = pet.自定义数据.get('装备');
  if (
    !entries ||
    !slots ||
    Object.getPrototypeOf(slots) !== Object.prototype ||
    !entries.every((item) => typeof item.唯一标识 === 'symbol') ||
    new Set(entries.map((item) => item.唯一标识)).size !== entries.length ||
    Object.entries(slots).some(
      ([key, item]) =>
        validatePetEquipmentSlot(pet, key) || (item && !canEquipPetItem(key, item, runtime.types)),
    )
  )
    return null;
  const record = {
    runtime,
    actor,
    pet,
    execution,
    state: runtime.state,
    directory: runtime.players,
    types: runtime.types,
    world: runtime.state.world,
    actorId: actor.id,
    actorValues: actorRoots.map((key) => actor[key]),
    inventory: actor.inventory,
    data: pet.自定义数据,
    slots,
    slotEntries: Object.entries(slots),
    entries: Object.freeze(entries.slice()),
    ids: entries.map((item) => item.唯一标识),
    owners: entries.map(getItemOwner),
    stopCollection: null,
  };
  return currentBundle(record, membership, { indexed: false }) ? record : null;
}

function installFusionPetRecord(record, membership) {
  const { pet } = record;
  if (!currentBundle(record, membership, { indexed: false })) return null;
  staged.set(pet, record);
  record.stopCollection = registerPetFusionCollection(pet, collectWorldFusionPet);
  if (!record.stopCollection) {
    staged.delete(pet);
    return null;
  }
  return record.entries;
}

/** Capture a carried quantity-one native pet before the caller moves it out of inventory. */
export function admitWorldFusionPet(runtime, actor, pet) {
  const record = prepareFusionPetRecord(runtime, actor, pet, 'carried');
  return record ? installFusionPetRecord(record, 'carried') : null;
}

/** The caller has already restored the real pet owner and its hidden gear in the real backpack.
 * Preparation validates that absent-pet graph directly; it never pretends the pet was collected.
 */
export function prepareWorldFusionPetRestore(runtime, actor, pet) {
  const record = prepareFusionPetRecord(runtime, actor, pet, 'staged');
  if (!record)
    throw Object.assign(new TypeError('Fusion checkpoint pet bundle is not stable'), {
      code: 'CHECKPOINT_FUSION_PET',
    });
  const token = Object.freeze({ current: () => currentBundle(record, 'staged', { indexed: false }) });
  restorePlans.set(token, record);
  return token;
}

/** Install only the held-material brand. Native owner, skills, status, gear and locks are unchanged. */
export function restoreWorldFusionPet(runtime, actor, token) {
  const record = restorePlans.get(token);
  if (!record || record.runtime !== runtime || record.actor !== actor || !token.current())
    throw Object.assign(new TypeError('Fusion checkpoint pet token expired'), {
      code: 'CHECKPOINT_FUSION_PET',
    });
  const entries = installFusionPetRecord(record, 'staged');
  if (!entries)
    throw Object.assign(new TypeError('Fusion checkpoint pet brand is occupied'), {
      code: 'CHECKPOINT_FUSION_PET',
    });
  restorePlans.delete(token);
  return entries;
}

/** Only the branded original graph is accepted; a pet-shaped DTO cannot supply equipment. */
export function peekWorldFusionPetBundle(runtime, actor, pet, { carried = false } = {}) {
  const record = staged.get(pet);
  return record &&
    record.runtime === runtime &&
    record.actor === actor &&
    currentBundle(record, carried ? 'carried' : 'staged')
    ? record.entries
    : null;
}

/** null means not staged. A return uses the original native collector and never transfers gear. */
export function collectWorldFusionPet(runtime, actor, pet, direct, effects) {
  const record = staged.get(pet);
  if (!record) return null;
  if (!peekWorldFusionPetBundle(runtime, actor, pet)) return false;
  const expired = new TypeError('Fusion pet inventory lifetime changed');
  const tx = {
    check() {
      if (!currentBundle(record, 'collecting')) throw expired;
    },
  };
  return withPetInventoryOperationLock(pet, () => {
    let returned = false;
    const wasDiscarded = pet.是否被丢弃;
    try {
      const result = collectPlayerItem(actor, pet, direct, guardPetInventoryEffects(effects, tx));
      tx.check();
      returned = result === true && currentBundle(record, 'carried');
      // Keep the brand until the enclosing fusion transaction commits. A later preview failure
      // can return this same pet to its old slot without inventing another execution lifetime.
      return returned;
    } catch (error) {
      if (error !== expired) throw error;
      return false;
    } finally {
      if (
        !returned &&
        currentBundle(record, 'collecting') &&
        pet.唯一标识 === record.ids[0] &&
        getItemOwner(pet) === actor &&
        record.inventory.get(record.ids[0]) === pet
      ) {
        record.inventory.delete(record.ids[0]);
        if (
          runtime.state.world === record.world &&
          actor.inventory === record.inventory &&
          pet.自定义数据 === record.data &&
          pet.是否被丢弃 === false
        )
          pet.是否被丢弃 = wasDiscarded;
      }
    }
  });
}

/** Release only this original lifetime; discard may expose orphaned gear in its captured bag. */
export function releaseWorldFusionPet(runtime, actor, pet, { discard = false } = {}) {
  const record = staged.get(pet);
  if (!record || record.runtime !== runtime || record.actor !== actor) return false;
  staged.delete(pet);
  record.stopCollection?.();
  if (discard)
    for (let index = 1; index < record.entries.length; index++) {
      const item = record.entries[index];
      if (
        item.唯一标识 === record.ids[index] &&
        record.inventory.get(record.ids[index]) === item &&
        getItemOwner(item) === record.owners[index] &&
        (!record.owners[index] || record.owners[index] === actor)
      )
        item.是否隐藏 = false;
    }
  return true;
}
