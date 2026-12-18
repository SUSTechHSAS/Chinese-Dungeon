import { deepClone } from '../features/items/cloning.js';
import {
  assertItemOwner,
  bindItemContext,
  getItemOwner,
  releaseItemContext,
} from '../features/items/ownership.js';
import { itemDomainsFor, isWorldActor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { getWorldActorPet } from './world-actor-pets.js';
import { detachWorldExplorationItem } from './world-actor-exploration.js';
import { peekWorldFusionPetBundle, releaseWorldFusionPet } from './world-actor-fusion-pets.js';

export class FusionRefusal extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/** A recipe preview is a detached data copy, never another item's execution binding. */
export function cloneWorldFusionItem(runtime, actor, source, created) {
  assertItemOwner(actor, source);
  const item = runtime.rules.cloning.克隆物品.call(void 0, source);
  if (!item || item === source || item.唯一标识 === source.唯一标识) throw new FusionRefusal('INVALID_CLONE');
  created.add(item);
  if (getItemOwner(item)) releaseItemContext(item, actor);
  const pet = source instanceof runtime.types.宠物;
  for (const key of Object.keys(source)) {
    if (['唯一标识', '显示元素', '已装备', '装备槽位', 'isActive'].includes(key)) continue;
    if (pet && ['回到玩家', '伤害来源缓存'].includes(key)) continue;
    if (pet && key === '自定义数据') {
      // Material conversions retain pet growth, but consuming the input returns its real
      // hidden gear. Neither those native instances nor class-erased copies belong to output.
      const data = new Map(source.自定义数据);
      data.set('装备', Object.fromEntries(Object.keys(data.get('装备') ?? {}).map((slot) => [slot, null])));
      data.delete('装备标识');
      data.delete('装备记录');
      item.自定义数据 = deepClone(data);
    } else if (source[key] && typeof source[key] === 'object') item[key] = deepClone(source[key]);
  }
  if (pet) Object.assign(item, { 是否已放置: false, 回到玩家: false, 伤害来源缓存: null });
  const domains = itemDomainsFor(runtime, actor);
  // Preview getters may read this actor's weapon/armor stats, but no preview is registered
  // as an executable weapon, scroll or pet. Collection replaces this temporary binding.
  if (domains)
    bindItemContext(item, actor, {
      inventory: domains.inventory,
      weapon: domains.weapon,
      armor: domains.armor,
      potion: domains.potion,
    });
  return item;
}

export function discardWorldFusionItem(runtime, actor, item) {
  if (!item || [...actor.inventory.values()].includes(item)) return;
  releaseWorldFusionPet(runtime, actor, item, { discard: true });
  getWorldActorPet(runtime, item)?.retire(true);
  detachWorldExplorationItem(runtime, actor, item);
  if (getItemOwner(item) === actor) releaseItemContext(item, actor);
  const timers = runtime.state.world.所有计时器;
  const index = timers.indexOf(item);
  if (index >= 0) timers.splice(index, 1);
}

/** Capture native inventory receipts and the staged objects a recipe is allowed to mutate. */
export function beginWorldFusionTransaction(runtime, actor, state, isCurrent) {
  const inventory = actor.inventory,
    equipment = actor.equipment,
    attributes = actor.attributes;
  const world = runtime.state.world,
    dungeon = world.地牢,
    floor = world.当前层数;
  const position = actor.position,
    origin = { ...position };
  const entries = [...inventory].map(([id, item]) => {
    assertItemOwner(actor, item);
    return {
      id,
      item,
      count: item.堆叠数量,
      equipped: item.已装备,
      slot: item.装备槽位,
      active: item.isActive,
      hidden: item.是否隐藏,
    };
  });
  const oldEquipment = [...equipment],
    oldSlots = state.items.slice(),
    oldGold = state.goldQuantities.slice();
  const energy = attributes.当前能量值;
  const staged = oldSlots.filter(Boolean).map((item) => {
    const values = deepClone(item.自定义数据);
    // These slots are real owned instances, not recipe data. A scalar deep clone would turn
    // their native classes into records and break the canonical hidden-gear identities on retry.
    if (item instanceof runtime.types.宠物) values.set('装备', item.自定义数据.get('装备'));
    return {
      item,
      id: item.唯一标识,
      data: item.自定义数据,
      values,
      count: item.堆叠数量,
      material: item.材质,
      uses: item.可用次数,
    };
  });
  const created = new Set(),
    notifications = [],
    destroyed = new Set();
  const canRestore = () =>
    isWorldActor(runtime, actor) &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    actor.attributes === attributes;
  const check = () => {
    if (
      !isCurrent() ||
      !canRestore() ||
      runtime.state.world !== world ||
      world.地牢 !== dungeon ||
      world.当前层数 !== floor ||
      actor.position !== position ||
      position.x !== origin.x ||
      position.y !== origin.y ||
      !(attributes.当前生命值 > 0)
    )
      throw new FusionRefusal('STALE_FUSION');
  };
  const collect = (item) => {
    check();
    assertItemOwner(actor, item);
    if (!oldSlots.includes(item)) created.add(item);
    // Native cloning copied the original binding; each delivered object must be adopted anew.
    // A staged pet returns through the original collection hook on its existing bundle lease.
    // Releasing that owner first would make its hidden gear appear to be another actor's graph.
    const petBundle = peekWorldFusionPetBundle(runtime, actor, item);
    if (getItemOwner(item) === actor && !petBundle) releaseItemContext(item, actor);
    const accepted = runActorInventoryOperation(runtime, actor, 'collectItem', item, true);
    check();
    if (!accepted) throw new FusionRefusal('CAPACITY_OR_COLLECTION');
    if (inventory.get(item.唯一标识) === item)
      adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
    return true;
  };
  const take = (index) => {
    check();
    const item = state.items[index];
    if (!item) return false;
    collect(item);
    state.items[index] = null;
    state.goldQuantities[index] = 0;
    return true;
  };
  const queueDestroy = (id) => {
    const item = oldSlots.find((value) => value?.唯一标识 === id);
    if (!item) throw new FusionRefusal('INVALID_MATERIAL');
    destroyed.add(item);
    return true;
  };
  const finalize = () => {
    check();
    const returnedGear = new Set();
    for (const item of destroyed) {
      if (inventory.has(item.唯一标识)) throw new FusionRefusal('MATERIAL_CONFLICT');
      if (!(item instanceof runtime.types.宠物)) continue;
      const bundle = peekWorldFusionPetBundle(runtime, actor, item);
      if (!bundle) throw new FusionRefusal('INVALID_PET_BUNDLE');
      for (const gear of bundle.slice(1)) {
        if (returnedGear.has(gear)) throw new FusionRefusal('INVALID_PET_BUNDLE');
        returnedGear.add(gear);
      }
    }
    // Native pet destruction returns its real equipment visibly. Reserve the complete final
    // visible footprint before the first irreversible material destructor, not one pet at a time.
    // The original output collection/stack/capacity rule above still ran before this pure check.
    if (
      [...inventory.values()].filter((item) => !item.是否隐藏).length + returnedGear.size >
      actor.inventoryCapacity
    )
      throw new FusionRefusal('CAPACITY_OR_COLLECTION');
    for (const item of destroyed) {
      check();
      const id = item.唯一标识;
      if (inventory.has(id)) throw new FusionRefusal('MATERIAL_CONFLICT');
      // The native disposal port takes an inventory ID. This private insertion is synchronous
      // and occurs only after every output/return has been accepted; it is never published.
      inventory.set(id, item);
      try {
        const petBundle = peekWorldFusionPetBundle(runtime, actor, item, { carried: true });
        if (getItemOwner(item) === actor && !petBundle) releaseItemContext(item, actor);
        if (!petBundle) adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
        runActorInventoryOperation(runtime, actor, 'destroyItem', id, true);
        check();
        if (inventory.get(id) === item) throw new FusionRefusal('MATERIAL_BUSY');
        releaseWorldFusionPet(runtime, actor, item);
      } finally {
        if (inventory.get(id) === item) inventory.delete(id);
      }
    }
  };
  const rollback = () => {
    if (
      !canRestore() ||
      staged.some((entry) => entry.item.唯一标识 !== entry.id || entry.item.自定义数据 !== entry.data)
    )
      return false;
    const ids = new Set(entries.map((entry) => entry.id));
    if (entries.some((entry) => inventory.has(entry.id) && inventory.get(entry.id) !== entry.item))
      return false;
    const extra = [...inventory].filter(
      ([id, item]) => !ids.has(id) && !created.has(item) && !oldSlots.includes(item),
    );
    inventory.clear();
    for (const entry of entries) {
      entry.item.堆叠数量 = entry.count;
      entry.item.已装备 = entry.equipped;
      entry.item.装备槽位 = entry.slot;
      entry.item.isActive = entry.active;
      entry.item.是否隐藏 = entry.hidden;
      inventory.set(entry.id, entry.item);
    }
    for (const [id, item] of extra) inventory.set(id, item);
    equipment.clear();
    for (const [slot, item] of oldEquipment) equipment.set(slot, item);
    for (const entry of staged) {
      entry.data.clear();
      for (const [key, value] of entry.values) entry.data.set(key, value);
      entry.item.堆叠数量 = entry.count;
      entry.item.材质 = entry.material;
      if (entry.uses !== undefined) entry.item.可用次数 = entry.uses;
    }
    state.items.splice(0, 4, ...oldSlots);
    state.goldQuantities.splice(0, 4, ...oldGold);
    attributes.当前能量值 = energy;
    return true;
  };
  const cleanup = () => {
    for (const item of new Set([...entries.map((entry) => entry.item), ...oldSlots]))
      if (item && inventory.get(item.唯一标识) === item && !state.items.includes(item))
        releaseWorldFusionPet(runtime, actor, item);
    for (const item of created)
      if (!state.items.includes(item) && item !== state.result) discardWorldFusionItem(runtime, actor, item);
  };
  return {
    check,
    collect,
    take,
    queueDestroy,
    finalize,
    rollback,
    cleanup,
    created,
    notifications,
    canRestore,
  };
}
