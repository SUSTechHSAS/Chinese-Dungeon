import { ActorDirectory } from '../core/player-directory.js';
import { TypeRegistry } from '../core/type-registry.js';
import {
  getItemOwner,
  hasItemContextDomains,
  prepareItemContextHandoff,
  resolveItemDomain,
} from '../features/items/ownership.js';
import { getItemWorkflowCheck } from '../features/items/workflow-scope.js';
import { armorChargeSource } from '../features/player/armor-charge.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { supportedWorldActorWeapons } from './world-actor-items.js';
import {
  createWorldActorWeaponDomain,
  isCurrentWorldActorWeaponBinding,
  isWorldActorWeaponBusy,
} from './world-actor-weapons.js';
import { captureWorldActorScrollHandoff, isSupportedWorldActorScroll } from './world-actor-scrolls.js';
import { captureWorldActorPetHandoff, isSupportedWorldActorPet } from './world-actor-pets.js';
import { isPetInventoryOperationBusy } from './world-actor-pet-items.js';
import {
  captureWorldActorExplorationHandoff,
  worldExplorationBusy,
  worldExplorationKind,
} from './world-actor-exploration.js';
import {
  nativeInventoryBombKind,
  isCollectibleRetiredInventoryBomb,
  isWorldBombBusy,
} from './world-actor-bombs.js';
import { nativeConsumableKind, isWorldConsumableBusy } from './world-actor-consumables.js';
import { nativePlantingSeedKind, isWorldSeedBusy } from './world-actor-seeds.js';
import { isNativePortableObstacle, isWorldObstacleBusy } from './world-actor-obstacles.js';
import { getWorldActorProjectileContext } from './world-actor-projectiles.js';
import { getConsumableWorldEffect } from './world-actor-consumable-effects.js';
import { getNativeSeedPlant } from './world-actor-seed-plants.js';
import { MAX_TRADE_ENTRIES } from '../features/network/trade-state.js';
import { readTradeEquipmentState, canRetireEquippedTradeTimer } from './world-trade-equipment.js';

const own = (object, key) => {
  const descriptor = object && Object.getOwnPropertyDescriptor(object, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};
const descriptorSame = (left, right) =>
  left === undefined
    ? right === undefined
    : right !== undefined &&
      ['value', 'get', 'set', 'writable', 'enumerable', 'configurable'].every(
        (key) => Object.hasOwn(left, key) === Object.hasOwn(right, key) && Object.is(left[key], right[key]),
      );
const mapEntries = Map.prototype.entries,
  mapGet = Map.prototype.get,
  mapSize = Object.getOwnPropertyDescriptor(Map.prototype, 'size').get,
  weakMapGet = WeakMap.prototype.get,
  weakMapHas = WeakMap.prototype.has,
  setValues = Set.prototype.values,
  setSize = Object.getOwnPropertyDescriptor(Set.prototype, 'size').get;
const directoryList = ActorDirectory.prototype.list,
  registryEntries = TypeRegistry.prototype.entries,
  localGetter = Object.getOwnPropertyDescriptor(ActorDirectory.prototype, 'local').get;
const directoryMethods = ['has', 'require', 'list'].map((key) => [key, own(ActorDirectory.prototype, key)]);
const mapMethods = Reflect.ownKeys(Map.prototype)
  .filter((key) => key !== 'size')
  .map((key) => [key, Object.getOwnPropertyDescriptor(Map.prototype, key)]);
const setMethods = Reflect.ownKeys(Set.prototype)
  .filter((key) => key !== 'size')
  .map((key) => [key, Object.getOwnPropertyDescriptor(Set.prototype, key)]);
const weakMapMethods = Reflect.ownKeys(WeakMap.prototype).map((key) => [
  key,
  Object.getOwnPropertyDescriptor(WeakMap.prototype, key),
]);
const weakMapProbe = Object.freeze({});
class RefusedHandoff extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
const requireHandoff = (condition, code = 'UNSUPPORTED_ITEM') => {
  if (!condition) throw new RefusedHandoff(code);
};

function nativeCollection(value, prototype, methods, sizeGetter) {
  if (!value || Object.getPrototypeOf(value) !== prototype || Object.hasOwn(value, 'size')) return false;
  if (Object.getOwnPropertyDescriptor(prototype, 'size')?.get !== sizeGetter) return false;
  if (
    !methods.every(([key, descriptor]) =>
      descriptorSame(descriptor, Object.getOwnPropertyDescriptor(prototype, key)),
    )
  )
    return false;
  if (!Reflect.ownKeys(value).every((key) => methods.some(([name]) => name === key))) return false;
  if (
    !methods.every(([key, descriptor]) => {
      const field = Object.getOwnPropertyDescriptor(value, key);
      return !field || (Object.hasOwn(field, 'value') && field.value === descriptor.value);
    })
  )
    return false;
  try {
    sizeGetter.call(value);
    return true;
  } catch {
    return false;
  }
}
const nativeMap = (value) => nativeCollection(value, Map.prototype, mapMethods, mapSize);
const nativeSet = (value) => nativeCollection(value, Set.prototype, setMethods, setSize);

function nativeWeakMap(value) {
  if (!value || Object.getPrototypeOf(value) !== WeakMap.prototype) return false;
  if (
    !weakMapMethods.every(([key, descriptor]) =>
      descriptorSame(descriptor, Object.getOwnPropertyDescriptor(WeakMap.prototype, key)),
    )
  )
    return false;
  if (!Reflect.ownKeys(value).every((key) => weakMapMethods.some(([name]) => name === key))) return false;
  if (
    !weakMapMethods.every(([key, descriptor]) => {
      const field = Object.getOwnPropertyDescriptor(value, key);
      return !field || (Object.hasOwn(field, 'value') && field.value === descriptor.value);
    })
  )
    return false;
  try {
    weakMapHas.call(value, weakMapProbe);
    return true;
  } catch {
    return false;
  }
}

/** Weak roots have no enumerable contents. Their identity is pinned by the containing floor;
 * actual status/animation entries are checked through the finite native entity graph below.
 */
function worldTablePin(table) {
  if (nativeMap(table)) return collectionPin(table);
  requireHandoff(nativeWeakMap(table));
  return () => nativeWeakMap(table);
}

function nativeDirectory(directory) {
  return (
    directory instanceof ActorDirectory &&
    Object.getPrototypeOf(directory) === ActorDirectory.prototype &&
    Object.getOwnPropertyDescriptor(ActorDirectory.prototype, 'local')?.get === localGetter &&
    !Object.hasOwn(directory, 'local') &&
    directoryMethods.every(([key, method]) => {
      const field = Object.getOwnPropertyDescriptor(directory, key);
      return (
        own(ActorDirectory.prototype, key) === method &&
        (!field || (Object.hasOwn(field, 'value') && field.value === method))
      );
    })
  );
}

function descriptorPin(object, keys = Reflect.ownKeys(object), dataOnly = false, exact = true) {
  const fields = keys.map((key) => [key, Object.getOwnPropertyDescriptor(object, key)]);
  requireHandoff(fields.every(([, field]) => field && (!dataOnly || Object.hasOwn(field, 'value'))));
  return () =>
    (!exact || Reflect.ownKeys(object).length === fields.length) &&
    fields.every(([key, field]) => descriptorSame(field, Object.getOwnPropertyDescriptor(object, key)));
}

function listValues(list) {
  requireHandoff(Array.isArray(list) && Object.getPrototypeOf(list) === Array.prototype);
  requireHandoff(
    Reflect.ownKeys(list).every(
      (key) =>
        key === 'length' ||
        (typeof key === 'string' &&
          /^(0|[1-9]\d*)$/.test(key) &&
          Number(key) < list.length &&
          Object.hasOwn(Object.getOwnPropertyDescriptor(list, key) ?? {}, 'value')),
    ),
  );
  return Array.from({ length: list.length }, (_, index) => own(list, String(index)));
}

function collectionPin(value) {
  if (Array.isArray(value)) {
    const values = listValues(value),
      same = descriptorPin(value, Reflect.ownKeys(value), true);
    return () => same() && value.length === values.length;
  }
  if (nativeMap(value)) {
    const entries = [...mapEntries.call(value)];
    return () =>
      nativeMap(value) &&
      mapSize.call(value) === entries.length &&
      [...mapEntries.call(value)].every(
        ([key, entry], index) => Object.is(key, entries[index][0]) && Object.is(entry, entries[index][1]),
      );
  }
  requireHandoff(nativeSet(value));
  const values = [...setValues.call(value)];
  return () =>
    nativeSet(value) &&
    setSize.call(value) === values.length &&
    [...setValues.call(value)].every((entry, index) => Object.is(entry, values[index]));
}

const actorKeys = [
  'attributes',
  'initialAttributes',
  'position',
  'inventory',
  'equipment',
  'statuses',
  'petStatuses',
  'activePets',
  'activeScrolls',
  'summons',
  'equipmentPage',
  'equipmentPageSize',
  'inventoryCapacity',
];
function captureActor(actor) {
  const fields = actorKeys.map((key) => [key, actor[key]]),
    sameDescriptors = descriptorPin(actor, ['id', ...actorKeys], false, false),
    sameInventory = collectionPin(actor.inventory),
    other = ['equipment', 'statuses', 'petStatuses', 'activePets', 'activeScrolls', 'summons'].map((key) =>
      collectionPin(actor[key]),
    ),
    sameAttributes = descriptorPin(actor.attributes, Reflect.ownKeys(actor.attributes), true),
    samePosition = descriptorPin(actor.position, Reflect.ownKeys(actor.position), true);
  requireHandoff(
    nativeMap(actor.inventory) &&
      nativeMap(actor.equipment) &&
      nativeMap(actor.petStatuses) &&
      nativeSet(actor.activeScrolls),
  );
  return {
    actor,
    inventory: actor.inventory,
    current: (mapsMoved = false) =>
      sameDescriptors() &&
      fields.every(([key, value]) => actor[key] === value) &&
      nativeMap(actor.inventory) &&
      (mapsMoved || sameInventory()) &&
      other.every((same) => same()) &&
      sameAttributes() &&
      samePosition(),
  };
}

function slotsOf(item) {
  const data = own(item, '自定义数据');
  if (!nativeMap(data)) return null;
  const slots = mapGet.call(data, '装备');
  if (slots == null) return null;
  requireHandoff(
    typeof slots === 'object' &&
      !Array.isArray(slots) &&
      [Object.prototype, null].includes(Object.getPrototypeOf(slots)),
    'INVALID_BUNDLE',
  );
  requireHandoff(
    Reflect.ownKeys(slots).every((key) =>
      Object.hasOwn(Object.getOwnPropertyDescriptor(slots, key) ?? {}, 'value'),
    ),
    'INVALID_BUNDLE',
  );
  return slots;
}

function captureWorld(runtime) {
  const world = runtime.state.world,
    layers = own(world, '所有地牢层');
  requireHandoff(nativeMap(layers));
  const sameLayers = collectionPin(layers),
    states = [...new Set([world, ...[...mapEntries.call(layers)].map(([, floor]) => floor)])],
    pins = [];
  for (const floor of states) {
    const keys = ['地牢', '地牢数组', '所有怪物', '所有计时器', '怪物状态表', '怪物动画状态'].filter((key) =>
      Object.hasOwn(floor, key),
    );
    pins.push(descriptorPin(floor, keys, true, false));
    for (const key of ['所有计时器', '所有怪物']) {
      const value = own(floor, key);
      if (value !== undefined) pins.push(collectionPin(value));
    }
    for (const key of ['怪物状态表', '怪物动画状态']) {
      const table = own(floor, key);
      requireHandoff(floor !== world || table !== undefined);
      if (table !== undefined) pins.push(worldTablePin(table));
    }
  }
  const keys = ['地牢', '当前层数', '房间地图', '房间列表', '怪物状态表', '所有计时器', '所有地牢层'];
  const sameWorld = descriptorPin(world, keys, true, false);
  return {
    states,
    current: () =>
      runtime.state.world === world && sameWorld() && sameLayers() && pins.every((same) => same()),
  };
}

function hasStatusSource(status, item) {
  if (!status || typeof status !== 'object') return false;
  const source = Object.getOwnPropertyDescriptor(status, '来源');
  requireHandoff(!source || Object.hasOwn(source, 'value'));
  return (
    source?.value === item || own(status, '关联怪物') === item || armorChargeSource(status, item) === true
  );
}

function sourceFree(runtime, actorSnapshots, world, moves, mapsMoved = false) {
  const selected = new Map(moves.map((move) => [move.item, move])),
    entities = new Set(moves.map(({ item }) => item)),
    tables = new Set();
  const observe = (entity) => {
    if (entity !== null && (typeof entity === 'object' || typeof entity === 'function')) entities.add(entity);
  };
  for (const { actor } of actorSnapshots) {
    for (const [, item] of mapEntries.call(actor.inventory)) {
      const move = selected.get(item);
      if (move && (mapsMoved ? move.to : move.from) !== actor) return false;
      const slots = slotsOf(item);
      if (slots)
        for (const key of Reflect.ownKeys(slots)) {
          const gear = own(slots, key),
            gearMove = selected.get(gear);
          if (gearMove && (!move || move.from !== gearMove.from || move.to !== gearMove.to)) return false;
        }
    }
    const active = listValues(actor.activePets),
      summons = listValues(actor.summons);
    for (const entity of [...active, ...summons]) observe(entity);
    if (
      [...mapEntries.call(actor.equipment)].some(([, item]) => {
        const move = selected.get(item);
        return move && (move.from !== actor || readTradeEquipmentState(actor, item)?.equipped !== true);
      }) ||
      [...setValues.call(actor.activeScrolls)].some((item) => selected.has(item)) ||
      [...active, ...summons].some((item) => selected.has(item))
    )
      return false;
    for (const pet of active) {
      const slots = slotsOf(pet);
      if (slots && Reflect.ownKeys(slots).some((key) => selected.has(own(slots, key)))) return false;
    }
    const statuses = [
      ...listValues(actor.statuses),
      ...[...mapEntries.call(actor.petStatuses)].map(([, status]) => status),
    ];
    if (
      [...mapEntries.call(actor.petStatuses)].some(([pet]) => selected.has(pet)) ||
      statuses.some((status) => moves.some(({ item }) => hasStatusSource(status, item)))
    )
      return false;
  }
  for (const floor of world.states) {
    const timers = own(floor, '所有计时器');
    if (timers) {
      const entries = listValues(timers);
      if (
        entries.some((item) => {
          const move = selected.get(item);
          return move && !canRetireEquippedTradeTimer(runtime, move.from, item, floor);
        })
      )
        return false;
      for (const item of entries) observe(item);
    }
    const monsters = own(floor, '所有怪物');
    if (monsters) for (const monster of listValues(monsters)) observe(monster);
    for (const key of ['怪物状态表', '怪物动画状态']) {
      const table = own(floor, key);
      if (table !== undefined) tables.add(table);
    }
    // Native cached floors store 地牢数组, whereas the active world stores 地牢.
    const dungeons = new Set(
      ['地牢', '地牢数组'].map((key) => own(floor, key)).filter((value) => value !== undefined),
    );
    for (const dungeon of dungeons)
      for (const row of listValues(dungeon))
        for (const cell of listValues(row)) {
          for (const key of ['关联物品', '关联怪物']) {
            const field = cell && Object.getOwnPropertyDescriptor(cell, key);
            requireHandoff(!field || Object.hasOwn(field, 'value'));
            if (selected.has(field?.value)) return false;
            observe(field?.value);
          }
        }
  }
  // Map compatibility retains real enumeration. WeakMap is queried only for actual references
  // observed in current/cached floors, roster pets/summons, and the selected item entries.
  for (const table of tables) {
    if (nativeMap(table)) {
      if (
        [...mapEntries.call(table)].some(
          ([target, status]) =>
            selected.has(target) || moves.some(({ item }) => hasStatusSource(status, item)),
        )
      )
        return false;
      continue;
    }
    requireHandoff(nativeWeakMap(table));
    for (const entity of entities) {
      if (!weakMapHas.call(table, entity)) continue;
      if (selected.has(entity)) return false;
      const status = weakMapGet.call(table, entity);
      if (moves.some(({ item }) => hasStatusSource(status, item))) return false;
    }
  }
  return moves.every(({ item }) => {
    if (getConsumableWorldEffect(runtime, item) || getNativeSeedPlant(runtime, item)) return false;
    const context = getWorldActorProjectileContext(runtime, item);
    return !context || isCollectibleRetiredInventoryBomb(runtime, item);
  });
}

function captureNativeItem(item, Type, approved) {
  requireHandoff(Object.isExtensible(item));
  const ownKeys = Reflect.ownKeys(item),
    sameItem = descriptorPin(item, ownKeys, true),
    prototypes = [];
  for (let prototype = Object.getPrototypeOf(item); prototype; prototype = Object.getPrototypeOf(prototype))
    prototypes.push([prototype, descriptorPin(prototype)]);
  const inherited = (key) => {
    for (const [prototype] of prototypes) {
      const field = Object.getOwnPropertyDescriptor(prototype, key);
      if (field) return field;
    }
  };
  for (const key of ownKeys) {
    const value = own(item, key),
      field = inherited(key);
    if (typeof value === 'function' || typeof field?.value === 'function' || field?.get || field?.set)
      requireHandoff(
        (approved.has(key) && approved.get(key) === value && typeof value === 'function') ||
          (Object.hasOwn(field ?? {}, 'value') && field.value === value && typeof value === 'function'),
      );
  }
  const data = own(item, '自定义数据');
  requireHandoff(nativeMap(data));
  const sameData = collectionPin(data),
    slots = slotsOf(item),
    sameSlots = slots && descriptorPin(slots, Reflect.ownKeys(slots), true);
  requireHandoff(
    typeof own(item, '唯一标识') === 'symbol' &&
      Number.isSafeInteger(own(item, '堆叠数量')) &&
      own(item, '堆叠数量') > 0 &&
      Number.isSafeInteger(own(item, '最大堆叠数量')) &&
      own(item, '最大堆叠数量') > 0 &&
      typeof own(item, '已装备') === 'boolean' &&
      typeof own(item, '是否隐藏') === 'boolean' &&
      own(item, '能否拾起') === true &&
      own(item, '是否正常物品') === true &&
      own(item, 'isActive') === false &&
      own(item, '激活中') !== true,
    'ITEM_BUSY',
  );
  return () =>
    Object.isExtensible(item) &&
    Object.getPrototypeOf(item) === Type.prototype &&
    sameItem() &&
    sameData() &&
    (!sameSlots || sameSlots()) &&
    prototypes.every(([prototype, same]) => same());
}

function classify(runtime, from, item) {
  if (worldExplorationKind(runtime, item)) {
    const family = captureWorldActorExplorationHandoff(runtime, from, item);
    requireHandoff(family, 'MISSING_BINDING');
    return { kind: 'family', family };
  }
  if (item instanceof runtime.types.宠物) {
    requireHandoff(isSupportedWorldActorPet(runtime, item));
    const family = captureWorldActorPetHandoff(runtime, from, item);
    requireHandoff(family, 'MISSING_BINDING');
    return { kind: 'family', family };
  }
  if (item instanceof runtime.types.卷轴类) {
    requireHandoff(isSupportedWorldActorScroll(runtime, item));
    const family = captureWorldActorScrollHandoff(runtime, from, item);
    requireHandoff(family, 'MISSING_BINDING');
    return { kind: 'family', family };
  }
  if (item instanceof runtime.types.武器类) {
    requireHandoff(
      supportedWorldActorWeapons.some(
        (name) => Object.getPrototypeOf(item) === runtime.types[name]?.prototype,
      ),
    );
    return { kind: 'weapon' };
  }
  if (item instanceof runtime.types.药水类) return { kind: 'potion' };
  if (item instanceof runtime.types.防御装备类) return { kind: 'armor' };
  if (
    nativeInventoryBombKind(runtime, item) ||
    nativeConsumableKind(runtime, item) ||
    nativePlantingSeedKind(runtime, item) ||
    isNativePortableObstacle(runtime, item)
  )
    return { kind: 'inventory' };
  return { kind: 'plain' };
}

const busy = (runtime, item) =>
  isWorldActorWeaponBusy(item) ||
  isPetInventoryOperationBusy(item) ||
  worldExplorationBusy(runtime, item) ||
  getItemWorkflowCheck(item) !== undefined;
const nativeBusy = (runtime) =>
  isWorldBombBusy(runtime) ||
  isWorldConsumableBusy(runtime) ||
  isWorldSeedBusy(runtime) ||
  isWorldObstacleBusy(runtime);

/** Prepare all native admission checks before any recipient record/domain is made. The host
 * owns final IDs/capacity and the two Map plans; it calls commit only after applying those plans.
 * A post-Map invariant failure throws for host fail-stop, never a pretend collect/retire rollback.
 */
export function prepareWorldTradeItemHandoffs(runtime, suppliedMoves) {
  let stage = 'input';
  try {
    const values = listValues(suppliedMoves);
    requireHandoff(values.length <= MAX_TRADE_ENTRIES, 'ITEM_LIMIT');
    const moves = values.map((move) => {
      requireHandoff(
        move &&
          [Object.prototype, null].includes(Object.getPrototypeOf(move)) &&
          ['from', 'to', 'item'].every((key) =>
            Object.hasOwn(Object.getOwnPropertyDescriptor(move, key) ?? {}, 'value'),
          ),
      );
      return { from: own(move, 'from'), to: own(move, 'to'), item: own(move, 'item') };
    });
    requireHandoff(new Set(moves.map(({ item }) => item)).size === moves.length, 'OVERLAPPING_ITEMS');
    stage = 'host-types';
    const directory = runtime.players,
      state = runtime.state,
      types = runtime.types,
      registry = runtime.registry;
    requireHandoff(
      nativeDirectory(directory) &&
        registry instanceof TypeRegistry &&
        Object.getPrototypeOf(registry) === TypeRegistry.prototype &&
        own(TypeRegistry.prototype, 'entries') === registryEntries &&
        !nativeBusy(runtime),
    );
    stage = 'actor-containers';
    const roster = directoryList.call(directory),
      actorSnapshots = roster.map(captureActor),
      participants = new Set(moves.flatMap(({ from, to }) => [from, to])),
      registered = registryEntries.call(registry);
    stage = 'world-containers';
    const world = captureWorld(runtime),
      admissions = [];
    for (const move of moves) {
      stage = 'native-item-shape';
      const { from, to, item } = move;
      requireHandoff(
        from !== to &&
          isWorldActor(runtime, from) &&
          isWorldActor(runtime, to) &&
          roster.includes(from) &&
          roster.includes(to),
        'INVALID_ACTOR',
      );
      requireHandoff(
        item &&
          typeof item === 'object' &&
          Reflect.ownKeys(item).every((key) =>
            Object.hasOwn(Object.getOwnPropertyDescriptor(item, key) ?? {}, 'value'),
          ),
      );
      const type = registered.find(
        ([name, Type]) => own(types, name) === Type && own(Type, 'prototype') === Object.getPrototypeOf(item),
      );
      requireHandoff(type && item instanceof types.物品);
      requireHandoff(
        mapGet.call(from.inventory, own(item, '唯一标识')) === item && !busy(runtime, item),
        'ITEM_BUSY',
      );
      const equipment = readTradeEquipmentState(from, item);
      requireHandoff(equipment, 'ITEM_BUSY');
      const retiresTimer = canRetireEquippedTradeTimer(runtime, from, item);
      const owner = getItemOwner(item),
        sourceBase = itemDomainsFor(runtime, from),
        targetBase = itemDomainsFor(runtime, to);
      requireHandoff(!owner || owner === from, 'FOREIGN_ITEM');
      requireHandoff(!owner || hasItemContextDomains(item, owner));
      requireHandoff(nativeMap(own(item, '自定义数据')));
      requireHandoff(
        sourceBase &&
          targetBase &&
          ['inventory', 'potion', 'armor', 'weapon'].every(
            (key) => own(sourceBase, key) && own(targetBase, key),
          ),
      );
      stage = 'native-item-family';
      const classified = classify(runtime, from, item);
      stage = 'native-item-descriptors';
      const pin = captureNativeItem(item, type[1], classified.family?.methods ?? new Map());
      requireHandoff(!classified.family || classified.family.canReceive(to, targetBase), 'ITEM_BUSY');
      if (classified.kind === 'weapon')
        requireHandoff(
          Object.values(Object.getOwnPropertyDescriptors(targetBase.weapon)).every((field) =>
            Object.hasOwn(field, 'value'),
          ),
        );
      let sourceDomains;
      stage = 'source-domains';
      if (owner) {
        if (classified.family) sourceDomains = classified.family.sourceDomains;
        else if (classified.kind === 'weapon') {
          const domain = resolveItemDomain(item, 'weapon', () => null)?.ports;
          requireHandoff(isCurrentWorldActorWeaponBinding(runtime, from, item, domain));
          sourceDomains = { inventory: sourceBase.inventory, weapon: domain };
        } else
          sourceDomains = {
            inventory: sourceBase.inventory,
            ...(['potion', 'armor'].includes(classified.kind)
              ? { [classified.kind]: sourceBase[classified.kind] }
              : {}),
          };
        requireHandoff(hasItemContextDomains(item, from, sourceDomains));
      }
      admissions.push({
        ...move,
        ...classified,
        owner,
        sourceBase,
        targetBase,
        pin,
        sourceDomains,
        id: own(item, '唯一标识'),
        equipment,
        retiresTimer,
      });
    }
    stage = 'hidden-bundle';
    for (const admission of admissions)
      if (own(admission.item, '是否隐藏')) {
        requireHandoff(
          admissions.some(
            (pet) =>
              pet !== admission &&
              pet.from === admission.from &&
              pet.to === admission.to &&
              isSupportedWorldActorPet(runtime, pet.item) &&
              slotsOf(pet.item) &&
              Reflect.ownKeys(slotsOf(pet.item)).some(
                (key) => own(slotsOf(pet.item), key) === admission.item,
              ),
          ),
          'INVALID_BUNDLE',
        );
      }
    let committed = false;
    const boundaryCurrent = (mapsMoved = false) =>
      !committed &&
      !runtime.disposed &&
      runtime.players === directory &&
      runtime.state === state &&
      runtime.types === types &&
      runtime.registry === registry &&
      nativeDirectory(directory) &&
      own(TypeRegistry.prototype, 'entries') === registryEntries &&
      directoryList.call(directory).length === roster.length &&
      directoryList.call(directory).every((actor, index) => actor === roster[index]) &&
      actorSnapshots.every((snapshot) => snapshot.current(mapsMoved && participants.has(snapshot.actor))) &&
      world.current() &&
      !nativeBusy(runtime) &&
      admissions.every(
        (entry) =>
          entry.pin() &&
          isWorldActor(runtime, entry.from) &&
          isWorldActor(runtime, entry.to) &&
          itemDomainsFor(runtime, entry.from) === entry.sourceBase &&
          itemDomainsFor(runtime, entry.to) === entry.targetBase &&
          getItemOwner(entry.item) === entry.owner &&
          !busy(runtime, entry.item) &&
          (!entry.owner || hasItemContextDomains(entry.item, entry.from, entry.sourceDomains)),
      ) &&
      sourceFree(runtime, actorSnapshots, world, moves, mapsMoved);
    const admittedCurrent = () =>
      boundaryCurrent() &&
      admissions.every(
        (entry) =>
          mapGet.call(entry.from.inventory, entry.id) === entry.item &&
          (!entry.family || entry.family.current()),
      );
    stage = 'source-boundary';
    requireHandoff(admittedCurrent(), 'STALE_ITEMS');
    const prepared = admissions.map((entry) => {
      stage = 'receiver-' + entry.kind;
      let family = null,
        domains;
      if (entry.family) {
        family = entry.family.prepare(entry.to, entry.targetBase);
        requireHandoff(family, 'STALE_ITEMS');
        domains = family.domains;
      } else if (entry.kind === 'weapon') {
        domains = {
          inventory: entry.targetBase.inventory,
          weapon: createWorldActorWeaponDomain(runtime, entry.to, entry.item, entry.targetBase.weapon),
        };
      } else if (entry.kind !== 'plain' || entry.owner)
        domains = {
          inventory: entry.targetBase.inventory,
          ...(['potion', 'armor'].includes(entry.kind) ? { [entry.kind]: entry.targetBase[entry.kind] } : {}),
        };
      const ownership = prepareItemContextHandoff(entry.item, entry.from, entry.to, domains);
      requireHandoff(ownership, 'STALE_ITEMS');
      return { ...entry, family, ownership };
    });
    const current = () => {
      try {
        return (
          admittedCurrent() &&
          prepared.every((entry) => entry.ownership.current() && (!entry.family || entry.family.current()))
        );
      } catch {
        return false;
      }
    };
    stage = 'prepared-boundary';
    requireHandoff(current(), 'STALE_ITEMS');
    return Object.freeze({
      current,
      commit() {
        requireHandoff(
          boundaryCurrent(true) &&
            prepared.every(
              (entry) =>
                entry.ownership.current() &&
                mapGet.call(entry.from.inventory, entry.id) !== entry.item &&
                mapGet.call(entry.to.inventory, entry.id) === entry.item,
            ),
          'TRADE_COMMIT_FAILED',
        );
        committed = true;
        for (const entry of prepared) entry.ownership.commit();
        for (const entry of prepared) entry.family?.commit();
        // All capacity, ownership, native-lifetime and descriptor checks have passed.
        // No native callbacks/events/await points run between transfer and slot retirement.
        for (const entry of prepared) {
          if (!entry.equipment.equipped) continue;
          Map.prototype.delete.call(entry.from.equipment, entry.equipment.slot);
          entry.item.已装备 = false;
          entry.item.装备槽位 = null;
          if (entry.retiresTimer)
            for (const floor of world.states)
              if (floor.所有计时器?.includes(entry.item))
                floor.所有计时器 = floor.所有计时器.filter((timer) => timer !== entry.item);
        }
      },
    });
  } catch (error) {
    return {
      ok: false,
      code: error instanceof RefusedHandoff ? error.code : 'UNSUPPORTED_ITEM',
      message: 'Native trade preflight refused: ' + stage,
    };
  }
}
