import { getItemOwner, releaseItemContext } from '../features/items/ownership.js';
import { collectPlayerItem } from '../features/inventory/actor-items.js';
import { dropPlayerItem } from '../features/inventory/actor-dropping.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { adoptLocalInventoryItem } from './owned-local-items.js';
import {
  getWorldActorPet,
  isSupportedWorldActorPet,
  nativeWorldActorPetMethods,
} from './world-actor-pets.js';
import { runActorInventoryOperation } from './player-items.js';
import { ActorDirectory } from '../core/player-directory.js';

// A dropped pet keeps its equipment references, but no longer owns hidden backpack entries.
// This is an execution handoff, never inferred from an ID supplied over the network.
const bundles = new WeakMap(),
  busy = new WeakSet(),
  heldMethods = new WeakMap(),
  fusionCollections = new WeakMap();

export const isPetInventoryOperationBusy = (pet) => busy.has(pet) || fusionCollections.has(pet);
// A held fusion brand is a stable lease; the synchronous inventory mutation lock is not.
export const isPetInventoryMutationBusy = (pet) => busy.has(pet);

/** A staged pet keeps its owner and equipment. Its trusted return path is not a dropped bundle. */
export function registerPetFusionCollection(pet, collect) {
  if (fusionCollections.has(pet) || typeof collect !== 'function') return null;
  const entry = { collect };
  fusionCollections.set(pet, entry);
  return () => {
    if (fusionCollections.get(pet) === entry) fusionCollections.delete(pet);
  };
}

export function withPetInventoryOperationLock(pet, run) {
  if (busy.has(pet)) return false;
  busy.add(pet);
  try {
    return run();
  } finally {
    busy.delete(pet);
  }
}

export function resumePetBundleMethods(pet) {
  const held = heldMethods.get(pet);
  if (!held) return;
  for (const [name, descriptor, wrapper] of held) {
    if (Object.getOwnPropertyDescriptor(pet, name)?.value !== wrapper) continue;
    if (descriptor) Object.defineProperty(pet, name, descriptor);
    else delete pet[name];
  }
  heldMethods.delete(pet);
}

function holdPetMethods(pet) {
  if (heldMethods.has(pet)) return;
  const held = [];
  for (const name of nativeWorldActorPetMethods) {
    if (typeof pet[name] !== 'function') continue;
    const descriptor = Object.getOwnPropertyDescriptor(pet, name);
    const wrapper = (...args) => (name === '当玩家被攻击' ? args[0] : undefined);
    held.push([name, descriptor, wrapper]);
    Object.defineProperty(pet, name, { configurable: true, writable: true, value: wrapper });
  }
  heldMethods.set(pet, held);
}

function lease(runtime, actor, pet) {
  const directory = runtime.players,
    world = runtime.state.world;
  const worldKeys = ['地牢', '当前层数', '怪物状态表', '怪物动画状态', '房间地图', '房间列表'];
  const worldValues = worldKeys.map((key) => world[key]);
  const keys = ['attributes', 'position', 'inventory', 'equipment', 'activePets', 'petStatuses'];
  const values = keys.map((key) => actor[key]);
  const id = pet.唯一标识,
    data = pet.自定义数据,
    slots = data.get('装备');
  const equipment = Object.entries(slots ?? {});
  const current = () =>
    runtime.players === directory &&
    (actor === getLocalActor(runtime) || isWorldActor(runtime, actor)) &&
    runtime.state.world === world &&
    worldKeys.every((key, i) => world[key] === worldValues[i]) &&
    keys.every((key, i) => actor[key] === values[i]) &&
    pet.唯一标识 === id &&
    pet.自定义数据 === data &&
    data.get('装备') === slots &&
    equipment.every(([key, item]) => slots[key] === item);
  const expired = new TypeError('Pet inventory lifetime changed');
  return {
    current,
    expired,
    check() {
      if (!current()) throw expired;
    },
  };
}

function gearOf(pet) {
  return Object.values(pet.自定义数据.get('装备') ?? {}).filter(Boolean);
}

export function carriedPetBundle(actor, pet, { staged = false } = {}) {
  const gear = gearOf(pet),
    entries = [pet, ...gear];
  if (pet.是否已放置 || new Set(entries).size !== entries.length) return null;
  if (
    entries.some(
      (item) =>
        (item === pet && staged
          ? actor.inventory.has(item.唯一标识)
          : actor.inventory.get(item.唯一标识) !== item) ||
        (getItemOwner(item) && getItemOwner(item) !== actor),
    )
  )
    return null;
  if (gear.some((item) => !item.是否隐藏 || item.已装备)) return null;
  const others = [...actor.inventory.values(), ...actor.activePets].filter((item) => item !== pet);
  if (
    others.some((other) =>
      Object.values(other.自定义数据?.get('装备') ?? {}).some((item) => gear.includes(item)),
    )
  )
    return null;
  return entries;
}

function adopt(runtime, actor, item) {
  resumePetBundleMethods(item);
  if (actor === getLocalActor(runtime)) adoptLocalInventoryItem(runtime, actor, item);
  else adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
}

function detach(runtime, actor, pet, entries) {
  getWorldActorPet(runtime, pet)?.retire(true);
  holdPetMethods(pet);
  for (const item of entries) {
    if (actor.inventory.get(item.唯一标识) === item) actor.inventory.delete(item.唯一标识);
    releaseItemContext(item, actor);
  }
  bundles.set(pet, entries);
}

function guardedEffects(effects, tx) {
  const guard = (fn) =>
    function (...args) {
      tx.check();
      const result = Reflect.apply(fn, this, args);
      tx.check();
      return result;
    };
  return Object.fromEntries(
    Object.entries(effects).map(([key, value]) => [
      key,
      typeof value !== 'function'
        ? value
        : guard(function (...args) {
            const result = Reflect.apply(value, this, args);
            return key.startsWith('get') && key !== 'getPetType' && typeof result === 'function'
              ? guard(result)
              : result;
          }),
    ]),
  );
}

export { guardedEffects as guardPetInventoryEffects };

function validDetachedBundle(runtime, pet, entries) {
  const gear = gearOf(pet);
  return (
    !pet.是否已放置 &&
    entries[0] === pet &&
    entries.length === gear.length + 1 &&
    gear.every((item) => entries.includes(item) && item.是否隐藏 && !item.已装备) &&
    new Set(entries.map((item) => item.唯一标识)).size === entries.length &&
    entries.every((item) => item.唯一标识 && !getItemOwner(item)) &&
    !runtime.players
      .list()
      .some(
        (actor) =>
          entries.some((item) => actor.inventory.get(item.唯一标识) === item) ||
          actor.activePets.includes(pet),
      )
  );
}

function inferDetachedBundle(runtime, pet) {
  if (!(runtime.players instanceof ActorDirectory) || !isSupportedWorldActorPet(runtime, pet)) return null;
  const gear = gearOf(pet),
    entries = [pet, ...gear];
  if (!gear.length || !validDetachedBundle(runtime, pet, entries)) return null;
  bundles.set(pet, entries);
  holdPetMethods(pet);
  return entries;
}

function ownsDeployedBundle(runtime, actor, pet) {
  const record = getWorldActorPet(runtime, pet);
  if (
    !pet.是否已放置 ||
    !actor.activePets.includes(pet) ||
    actor.inventory.get(pet.唯一标识) === pet ||
    (getItemOwner(pet) && getItemOwner(pet) !== actor) ||
    (actor !== getLocalActor(runtime) && (record?.actor !== actor || !record.current()))
  )
    return false;
  const gear = gearOf(pet);
  return (
    new Set(gear).size === gear.length &&
    gear.every(
      (item) =>
        actor.inventory.get(item.唯一标识) === item &&
        item.是否隐藏 &&
        !item.已装备 &&
        (!getItemOwner(item) || getItemOwner(item) === actor),
    ) &&
    !runtime.players
      .list()
      .some(
        (other) =>
          other !== actor && (other.activePets.includes(pet) || other.inventory.get(pet.唯一标识) === pet),
      )
  );
}

/** Keep the native collection callback, capacity rule and presentation, then adopt the whole bundle. */
export function collectActorPetBundle(runtime, actor, pet, direct, effects) {
  const fusion = fusionCollections.get(pet);
  if (fusion) return fusion.collect(runtime, actor, pet, direct, effects);
  const entries = bundles.get(pet) ?? inferDetachedBundle(runtime, pet);
  if (!entries) {
    if (
      runtime.players instanceof ActorDirectory &&
      isSupportedWorldActorPet(runtime, pet) &&
      gearOf(pet).length &&
      !ownsDeployedBundle(runtime, actor, pet)
    )
      return false;
    return collectPlayerItem(actor, pet, direct, effects);
  }
  if (
    busy.has(pet) ||
    !validDetachedBundle(runtime, pet, entries) ||
    entries.some((item) => actor.inventory.has(item.唯一标识))
  )
    return false;
  const tx = lease(runtime, actor, pet),
    inventory = actor.inventory;
  if ([...inventory.values()].filter((item) => !item.是否隐藏).length >= actor.inventoryCapacity)
    return false;
  busy.add(pet);
  try {
    tx.check();
    const result = collectPlayerItem(actor, pet, direct, guardedEffects(effects, tx));
    tx.check();
    if (!result || inventory.get(pet.唯一标识) !== pet) return false;
    resumePetBundleMethods(pet);
    for (const item of entries.slice(1)) {
      tx.check();
      if (inventory.has(item.唯一标识) || getItemOwner(item)) throw tx.expired;
      inventory.set(item.唯一标识, item);
      adopt(runtime, actor, item);
      tx.check();
    }
    bundles.delete(pet);
    return true;
  } catch (error) {
    if (error !== tx.expired) throw error;
    return false;
  } finally {
    if (bundles.get(pet) === entries) {
      const record = getWorldActorPet(runtime, pet);
      if (record?.actor === actor) record.retire(true);
      for (const item of entries) {
        if (inventory.get(item.唯一标识) === item) inventory.delete(item.唯一标识);
        releaseItemContext(item, actor);
      }
      holdPetMethods(pet);
    }
    busy.delete(pet);
  }
}

function petDropTransaction(runtime, actor, pet, effects, tx) {
  const inventory = actor.inventory,
    equipment = actor.equipment,
    id = pet.唯一标识,
    data = pet.自定义数据;
  const before = Object.fromEntries(
    ['x', 'y', '已装备', '装备槽位', '是否被丢弃', 'isActive'].map((key) => [key, pet[key]]),
  );
  const dungeon = runtime.state.world.地牢,
    itemType = runtime.data.单元格类型.物品;
  let accepted = false,
    placement;
  const wrapped = {
    ...effects,
    getOnDrop(selected, item) {
      const method = effects.getOnDrop(selected, item);
      return function (...args) {
        const result = Reflect.apply(method, this, args);
        tx.check();
        if (inventory.get(id) !== pet) throw tx.expired;
        accepted = Boolean(result);
        return result;
      };
    },
    getPlaceItem(selected) {
      const method = effects.getPlaceItem(selected);
      return (item, x, y) => {
        tx.check();
        const row = dungeon[y],
          cell = row?.[x];
        if (!cell || cell.关联物品) throw tx.expired;
        placement = { x, y, row, cell, type: cell.类型 };
        const result = Reflect.apply(method, undefined, [item, x, y]);
        tx.check();
        if (dungeon[y] !== row || row[x] !== cell || cell.关联物品 !== pet || pet.x !== x || pet.y !== y)
          throw tx.expired;
        return result;
      };
    },
  };
  const rollback = () => {
    if (
      !accepted ||
      pet.唯一标识 !== id ||
      pet.自定义数据 !== data ||
      (getItemOwner(pet) && getItemOwner(pet) !== actor)
    )
      return;
    if (placement) {
      const { x, y, row, cell, type } = placement;
      if (dungeon[y] === row && row[x] === cell && cell.关联物品 === pet) {
        cell.关联物品 = null;
        if (cell.类型 === itemType) cell.类型 = type;
      }
      if (pet.x === x) pet.x = before.x;
      if (pet.y === y) pet.y = before.y;
    }
    if (!inventory.has(id)) inventory.set(id, pet);
    if (before.已装备 && !equipment.has(before.装备槽位)) equipment.set(before.装备槽位, pet);
    for (const [key, value] of [
      ['已装备', false],
      ['装备槽位', null],
      ['是否被丢弃', true],
      ['isActive', false],
    ])
      if (pet[key] === value) pet[key] = before[key];
  };
  return { effects: guardedEffects(wrapped, tx), rollback };
}

/** Drop one native pet plus its hidden equipment; rejected placement changes neither backpack. */
export function dropActorPetBundle(runtime, actor, id, world, effects) {
  const pet = actor.inventory.get(id);
  if (!isSupportedWorldActorPet(runtime, pet)) return dropPlayerItem(actor, id, world, effects);
  const entries = carriedPetBundle(actor, pet),
    record = getWorldActorPet(runtime, pet);
  if (!entries || busy.has(pet) || record?.frame) return false;
  const tx = lease(runtime, actor, pet);
  const drop = petDropTransaction(runtime, actor, pet, effects, tx);
  busy.add(pet);
  try {
    const dropped = dropPlayerItem(actor, id, world, drop.effects);
    tx.check();
    if (dropped) detach(runtime, actor, pet, entries);
    return dropped;
  } catch (error) {
    drop.rollback();
    if (error !== tx.expired) throw error;
    return false;
  } finally {
    busy.delete(pet);
  }
}

/** Capacity is checked before retiring the old execution lifetime. A failed pickup rolls back
 * only into the captured source graph, never into an actor or world replaced by a callback.
 */
export function giveActorPetBundle(runtime, from, to, pet) {
  const entries = carriedPetBundle(from, pet),
    record = getWorldActorPet(runtime, pet);
  if (!entries || busy.has(pet) || record?.frame || pet.已装备 || pet.激活中) return false;
  if (
    [...to.inventory.values()].filter((item) => !item.是否隐藏).length >= to.inventoryCapacity ||
    entries.some((item) => to.inventory.has(item.唯一标识))
  )
    return false;
  const source = lease(runtime, from, pet),
    recipient = lease(runtime, to, pet);
  busy.add(pet);
  try {
    source.check();
    recipient.check();
    detach(runtime, from, pet, entries);
  } finally {
    busy.delete(pet);
  }
  let given = false;
  try {
    source.check();
    recipient.check();
    given = runActorInventoryOperation(runtime, to, 'collectItem', pet, true) === true;
    return given;
  } finally {
    if (
      !given &&
      source.current() &&
      bundles.get(pet) === entries &&
      entries.every((item) => !getItemOwner(item) && !from.inventory.has(item.唯一标识))
    ) {
      for (const item of entries) {
        from.inventory.set(item.唯一标识, item);
        adopt(runtime, from, item);
      }
      bundles.delete(pet);
    }
  }
}
