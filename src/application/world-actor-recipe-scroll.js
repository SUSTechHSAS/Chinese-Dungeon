import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { destroyActorInventoryItem } from './player-items.js';
import { bindItemContext, getItemOwner, hasItemContextDomains } from '../features/items/ownership.js';
import { useRecipeScroll } from '../features/items/recipe-scroll.js';
import { cloneHostData, hostStateKey } from '../features/network/host-state-data.js';
import {
  validateNativeRecipeForRuntime,
  getWorldRecipeKnowledge,
  captureWorldRecipeKnowledge,
  notifyWorldRecipeKnowledgeChanged,
} from './world-recipe-knowledge.js';

const lives = new WeakMap();
const integer = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
const refuse = (code) => Object.assign(new TypeError(code), { code });
const presentationFields = new Set(['显示元素', '装备按钮']);

function life(runtime) {
  if (!lives.has(runtime)) {
    const state = { alive: true, busy: false };
    lives.set(runtime, state);
    runtime.onDispose?.(() => {
      state.alive = false;
    });
  }
  return lives.get(runtime);
}
export const isWorldRecipeScrollBusy = (runtime) => lives.get(runtime)?.busy === true;
export const nativeRecipeScrollKind = (runtime, item) =>
  item && Object.getPrototypeOf(item) === runtime.types.配方卷轴?.prototype ? '配方卷轴' : null;
export const routesNativeRecipeScrollUse = (runtime, item) =>
  runtime.players instanceof ActorDirectory &&
  !runtime.state.network?.联机模式 &&
  nativeRecipeScrollKind(runtime, item) !== null;

function nativeMap(value) {
  return (
    value instanceof Map &&
    Object.getPrototypeOf(value) === Map.prototype &&
    Reflect.ownKeys(Object.getOwnPropertyDescriptors(value)).length === 0
  );
}
function nativeArray(value) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) return false;
  const fields = Object.getOwnPropertyDescriptors(value),
    keys = Reflect.ownKeys(fields);
  return (
    keys.length === value.length + 1 &&
    keys.every(
      (key) =>
        typeof key === 'string' &&
        Object.hasOwn(fields[key], 'value') &&
        (key === 'length' || /^(0|[1-9]\d*)$/.test(key)),
    ) &&
    keys.filter((key) => key !== 'length').every((key) => Number(key) < value.length)
  );
}
function registered(runtime, actor) {
  const directory = runtime.players;
  return (
    !runtime.disposed &&
    life(runtime).alive &&
    !runtime.state.network?.联机模式 &&
    directory instanceof ActorDirectory &&
    actor &&
    directory.has(actor.id) &&
    directory.require(actor.id) === actor &&
    (actor === directory.local ? !directory.localIsObserver : isWorldActor(runtime, actor))
  );
}
function snapshotItem(item) {
  const fields = Object.getOwnPropertyDescriptors(item);
  if (
    Reflect.ownKeys(fields).some((key) => !Object.hasOwn(fields[key], 'value')) ||
    !nativeMap(item.自定义数据)
  )
    throw refuse('INVALID_RECIPE_SCROLL_ITEM');
  return {
    item,
    fields,
    prototype: Object.getPrototypeOf(item),
    data: item.自定义数据,
    values: new Map(item.自定义数据),
  };
}
function itemCurrent(record) {
  const { item, fields, prototype, data, values } = record,
    current = Object.getOwnPropertyDescriptors(item);
  const keys = Reflect.ownKeys(fields).filter((key) => !presentationFields.has(key));
  if (
    Object.getPrototypeOf(item) !== prototype ||
    Reflect.ownKeys(current).filter((key) => !presentationFields.has(key)).length !== keys.length ||
    !keys.every(
      (key) => Object.hasOwn(current[key] ?? {}, 'value') && Object.is(current[key].value, fields[key].value),
    )
  )
    return false;
  return (
    nativeMap(data) &&
    item.自定义数据 === data &&
    data.size === values.size &&
    [...values].every(([key, value]) => data.has(key) && Object.is(data.get(key), value))
  );
}
function methodCurrent(item, name, expected) {
  for (let source = item; source; source = Object.getPrototypeOf(source)) {
    const descriptor = Object.getOwnPropertyDescriptor(source, name);
    if (descriptor) return Object.hasOwn(descriptor, 'value') && descriptor.value === expected;
  }
  return false;
}
function clearedItemCurrent(item, prototype) {
  const fields = Object.getOwnPropertyDescriptors(item),
    data = fields.自定义数据?.value;
  return (
    Object.getPrototypeOf(item) === prototype &&
    fields.唯一标识?.value === null &&
    fields.已装备?.value === false &&
    fields.装备槽位?.value === null &&
    nativeMap(data) &&
    data.size === 0
  );
}
const mapCurrent = (map, expected) =>
  nativeMap(map) &&
  map.size === expected.size &&
  [...expected].every(([key, value]) => map.get(key) === value);
const arrayCurrent = (array, expected) =>
  nativeArray(array) &&
  array.length === expected.length &&
  expected.every((value, index) => array[index] === value);
const originalAppend = (array, saved, recipe) =>
  nativeArray(array) &&
  array.length === saved.length + 1 &&
  saved.every((value, index) => array[index] === value) &&
  array[saved.length] === recipe;

/** The original leaf decides wet/known/new knowledge, including description de-duplication.
 * Its only admitted writes are one shared recipe append and destruction of this real private root. */
export function useActorRecipeScroll(runtime, actor, item) {
  if (!nativeRecipeScrollKind(runtime, item)) return { used: false, unsupported: true };
  if (isWorldRecipeScrollBusy(runtime)) return { used: false, busy: true };
  let rollback;
  const state = life(runtime);
  try {
    const base = runtime.types.物品?.prototype,
      itemFields = Object.getOwnPropertyDescriptors(item);
    if (Reflect.ownKeys(itemFields).some((key) => !Object.hasOwn(itemFields[key], 'value')))
      throw refuse('INVALID_RECIPE_SCROLL_ITEM');
    const data = itemFields.自定义数据?.value;
    if (
      !registered(runtime, actor) ||
      !base ||
      item.constructor !== runtime.types.配方卷轴 ||
      item.使用 !== runtime.types.配方卷轴.prototype.使用 ||
      !['安全销毁', '取消装备', '获取名称'].every((name) => item[name] === base[name]) ||
      !['唯一标识', '自定义数据', '已装备', '装备槽位'].every(
        (name) => itemFields[name]?.writable === true,
      ) ||
      !nativeMap(actor.inventory) ||
      !nativeMap(actor.equipment) ||
      !nativeMap(data) ||
      typeof item.唯一标识 !== 'symbol' ||
      actor.inventory.get(item.唯一标识) !== item ||
      (getItemOwner(item) && getItemOwner(item) !== actor) ||
      !integer(item.堆叠数量, 1) ||
      !integer(item.最大堆叠数量, 1) ||
      item.堆叠数量 > item.最大堆叠数量 ||
      typeof item.强化 !== 'boolean' ||
      typeof item.已装备 !== 'boolean' ||
      typeof item.isActive !== 'boolean' ||
      item.是否隐藏 ||
      item.能否拾起 !== true ||
      item.是否正常物品 !== true ||
      (data.get('静默回合') != null && !integer(data.get('静默回合'))) ||
      !Number.isFinite(actor.attributes?.当前生命值) ||
      actor.attributes.当前生命值 <= 0 ||
      actor.attributes.允许移动 !== 0
    )
      throw refuse('INVALID_RECIPE_SCROLL');
    const recipe = data.get('recipe');
    if (!validateNativeRecipeForRuntime(runtime, recipe)) throw refuse('INVALID_RECIPE_SCROLL_DATA');
    const recipeKey = hostStateKey(cloneHostData(recipe));
    const { discoveredRecipes, fusionRecipes } = getWorldRecipeKnowledge(runtime);
    if (
      !nativeArray(discoveredRecipes) ||
      !nativeArray(fusionRecipes) ||
      discoveredRecipes === fusionRecipes ||
      runtime.state.game.已发现的程序生成配方 !== discoveredRecipes ||
      runtime.data.融合配方列表 !== fusionRecipes
    )
      throw refuse('INVALID_RECIPE_SCROLL_KNOWLEDGE');

    const directory = runtime.players,
      world = runtime.state.world,
      dungeon = world.地牢,
      floor = world.当前层数,
      size = world.地牢大小,
      game = runtime.state.game,
      runtimeData = runtime.data,
      attributes = actor.attributes,
      position = actor.position,
      inventory = actor.inventory,
      equipment = actor.equipment,
      pets = actor.activePets,
      petStatuses = actor.petStatuses,
      statuses = actor.statuses,
      scrolls = actor.activeScrolls,
      capacity = actor.inventoryCapacity,
      x = position?.x,
      y = position?.y,
      id = item.唯一标识,
      health = attributes.当前生命值,
      energy = attributes.当前能量值,
      local = actor === getLocalActor(runtime);
    if (
      !integer(size, 1) ||
      !integer(floor) ||
      !Array.isArray(dungeon) ||
      dungeon.length !== size ||
      !integer(x) ||
      !integer(y) ||
      x >= size ||
      y >= size ||
      !dungeon[y]?.[x] ||
      !integer(capacity, 1)
    )
      throw refuse('INVALID_RECIPE_SCROLL_WORLD');
    const cell = dungeon[y][x],
      savedInventory = new Map(inventory),
      savedEquipment = new Map(equipment),
      savedDiscovered = discoveredRecipes.slice(),
      savedFusion = fusionRecipes.slice();
    const records = new Map(
      [...inventory].map(([key, entry]) => {
        if (
          !(entry instanceof runtime.types.物品) ||
          key !== entry.唯一标识 ||
          (getItemOwner(entry) && getItemOwner(entry) !== actor)
        )
          throw refuse('INVALID_RECIPE_SCROLL_INVENTORY');
        return [entry, snapshotItem(entry)];
      }),
    );
    const selectedRecord = records.get(item);
    if (
      [...equipment].some(
        ([slot, entry]) =>
          !integer(slot, 1) ||
          (entry != null &&
            (inventory.get(entry.唯一标识) !== entry || entry.装备槽位 !== slot || !entry.已装备)),
      ) ||
      new Set([...equipment.values()].filter(Boolean)).size !==
        [...equipment.values()].filter(Boolean).length ||
      (item.已装备
        ? equipment.get(item.装备槽位) !== item
        : item.装备槽位 !== null || [...equipment.values()].includes(item))
    )
      throw refuse('INVALID_RECIPE_SCROLL_EQUIPMENT');
    const inventoryDomain = local
      ? getLocalItemLifecycleDomain(runtime).ports
      : itemDomainsFor(runtime, actor)?.inventory;
    if (!inventoryDomain) throw refuse('INVALID_RECIPE_SCROLL_OWNER');
    if (!getItemOwner(item)) bindItemContext(item, actor, { inventory: inventoryDomain });
    if (!hasItemContextDomains(item, actor, { inventory: inventoryDomain }))
      throw refuse('INVALID_RECIPE_SCROLL_OWNER');
    const methods = {
      constructor: item.constructor,
      use: item.使用,
      destroy: item.安全销毁,
      unequip: item.取消装备,
      name: item.获取名称,
    };

    let expectedInventory = new Map(savedInventory),
      expectedEquipment = new Map(savedEquipment),
      expectedDiscovered = savedDiscovered,
      expectedFusion = savedFusion,
      discovered = false,
      addedToCatalog = false,
      validatedDiscovery = false,
      destroyed = false;
    const rootsCurrent = () =>
      registered(runtime, actor) &&
      runtime.players === directory &&
      runtime.state.world === world &&
      world.地牢 === dungeon &&
      world.当前层数 === floor &&
      world.地牢大小 === size &&
      dungeon[y]?.[x] === cell &&
      runtime.state.game === game &&
      runtime.data === runtimeData &&
      game.已发现的程序生成配方 === discoveredRecipes &&
      runtimeData.融合配方列表 === fusionRecipes &&
      actor.attributes === attributes &&
      attributes.当前生命值 === health &&
      Object.is(attributes.当前能量值, energy) &&
      attributes.允许移动 === 0 &&
      actor.position === position &&
      position.x === x &&
      position.y === y &&
      actor.inventory === inventory &&
      actor.equipment === equipment &&
      actor.activePets === pets &&
      actor.petStatuses === petStatuses &&
      actor.statuses === statuses &&
      actor.activeScrolls === scrolls &&
      actor.inventoryCapacity === capacity;
    const current = () =>
      rootsCurrent() &&
      hostStateKey(cloneHostData(recipe)) === recipeKey &&
      arrayCurrent(discoveredRecipes, expectedDiscovered) &&
      arrayCurrent(fusionRecipes, expectedFusion) &&
      mapCurrent(inventory, expectedInventory) &&
      mapCurrent(equipment, expectedEquipment) &&
      getItemOwner(item) === actor &&
      (destroyed ? clearedItemCurrent(item, selectedRecord.prototype) : itemCurrent(selectedRecord)) &&
      methodCurrent(item, 'constructor', methods.constructor) &&
      methodCurrent(item, '使用', methods.use) &&
      methodCurrent(item, '安全销毁', methods.destroy) &&
      methodCurrent(item, '取消装备', methods.unequip) &&
      methodCurrent(item, '获取名称', methods.name) &&
      [...records].every(([entry, record]) => entry === item || itemCurrent(record));
    const check = () => {
      if (!current()) throw refuse('STALE_RECIPE_SCROLL_SCOPE');
    };
    const acceptLeafWrites = () => {
      if (!rootsCurrent()) throw refuse('STALE_RECIPE_SCROLL_SCOPE');
      if (!arrayCurrent(discoveredRecipes, expectedDiscovered)) {
        if (discovered || !originalAppend(discoveredRecipes, savedDiscovered, recipe))
          throw refuse('INVALID_RECIPE_SCROLL_DISCOVERY_RECEIPT');
        discovered = true;
        expectedDiscovered = [...savedDiscovered, recipe];
      }
      if (!arrayCurrent(fusionRecipes, expectedFusion)) {
        if (!discovered || addedToCatalog || !originalAppend(fusionRecipes, savedFusion, recipe))
          throw refuse('INVALID_RECIPE_SCROLL_CATALOG_RECEIPT');
        addedToCatalog = true;
        expectedFusion = [...savedFusion, recipe];
      }
      check();
      if (discovered && !validatedDiscovery) {
        // Validate the actual whole shared table before notification or consumption. A valid
        // single recipe must not push publication over its native count/aggregate byte bounds.
        captureWorldRecipeKnowledge(runtime);
        validatedDiscovery = true;
        check();
      }
    };
    const selected = (value) => {
      if (value !== actor) throw refuse('FOREIGN_RECIPE_SCROLL_ACTOR');
      acceptLeafWrites();
    };
    const ownMapChange = (map, saved, key) =>
      nativeMap(map) &&
      [...map].every(([k, value]) => saved.get(k) === value) &&
      [...saved].every(([k, value]) => k === key || map.get(k) === value);
    rollback = () => {
      if (
        !rootsCurrent() ||
        getItemOwner(item) !== actor ||
        !ownMapChange(inventory, savedInventory, id) ||
        !ownMapChange(equipment, savedEquipment, selectedRecord.fields.装备槽位.value) ||
        !(
          arrayCurrent(discoveredRecipes, savedDiscovered) ||
          originalAppend(discoveredRecipes, savedDiscovered, recipe)
        ) ||
        !(arrayCurrent(fusionRecipes, savedFusion) || originalAppend(fusionRecipes, savedFusion, recipe)) ||
        ![...records].every(([entry, record]) => entry === item || itemCurrent(record))
      )
        return;
      discoveredRecipes.length = savedDiscovered.length;
      fusionRecipes.length = savedFusion.length;
      inventory.clear();
      for (const [key, entry] of savedInventory) inventory.set(key, entry);
      equipment.clear();
      for (const [key, entry] of savedEquipment) equipment.set(key, entry);
      Object.defineProperties(item, selectedRecord.fields);
      selectedRecord.data.clear();
      for (const [key, value] of selectedRecord.values) selectedRecord.data.set(key, value);
    };
    const ports = {
      assertActor: selected,
      game: {
        getDiscoveredRecipes(value) {
          selected(value);
          return discoveredRecipes;
        },
      },
      data: {
        getFusionRecipes(value) {
          selected(value);
          return fusionRecipes;
        },
      },
      inventory: {
        destroyItem(value, targetId, direct) {
          selected(value);
          if (!discovered || destroyed || targetId !== id || direct !== true)
            throw refuse('INVALID_RECIPE_SCROLL_DESTRUCTION');
          const slot = item.装备槽位,
            result = destroyActorInventoryItem(runtime, actor, id, true);
          if (
            result !== true ||
            !rootsCurrent() ||
            inventory.has(id) ||
            [...equipment.values()].includes(item) ||
            !clearedItemCurrent(item, selectedRecord.prototype)
          )
            throw refuse('INVALID_RECIPE_SCROLL_DESTRUCTION_RECEIPT');
          expectedInventory.delete(id);
          if (slot != null) expectedEquipment.delete(slot);
          destroyed = true;
          check();
          return result;
        },
      },
      effects: {
        notify(value, message, level) {
          selected(value);
          if (local) runtime.rules.notifications.显示通知.call(void 0, message, level);
          else runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
          check();
        },
      },
    };
    state.busy = true;
    check();
    const result = useRecipeScroll(actor, item, ports);
    acceptLeafWrites();
    if (
      result === true
        ? destroyed !== discovered || (discovered && !validatedDiscovery)
        : discovered || addedToCatalog || destroyed
    )
      throw refuse('INVALID_RECIPE_SCROLL_USE_RECEIPT');
    rollback = null;
    if (result === true) notifyWorldRecipeKnowledgeChanged(runtime);
    check();
    return { used: result === true, ...(result === 0 ? { value: 0 } : {}) };
  } catch (error) {
    rollback?.();
    return { used: false, unsupported: true, code: error?.code ?? 'INVALID_RECIPE_SCROLL_STATE' };
  } finally {
    state.busy = false;
  }
}
