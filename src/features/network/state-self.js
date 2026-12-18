import { assertItemOwner, copyItemContext } from '../items/ownership.js';
import { canEquipPetItem, validatePetEquipmentSlot } from '../pets/equipment.js';
import { validatePlayerExploration } from './player-exploration.js';

export const PRIVATE_GRAPH_FIELDS = Object.freeze([
  'items',
  'inventory',
  'equipment',
  'statuses',
  'pets',
  'petStatuses',
  'scrolls',
  'fusion',
]);

/** Small position/attribute updates share the unchanged, immutable wire graph. */
export function mergeNetworkSelf(previous, patch) {
  const result = previous ? { ...previous, ...structuredClone(patch ?? {}) } : structuredClone(patch);
  // Older complete bundles have no terminal receipt. An incremental omission keeps the receipt.
  if (!Object.hasOwn(result, 'ending')) result.ending = null;
  if (!Object.hasOwn(result, 'exploration')) result.exploration = null;
  if (!Object.hasOwn(result, 'teleport')) result.teleport = null;
  if (previous && patch?.attributes) result.attributes = { ...previous.attributes, ...patch.attributes };
  return result;
}

export function validateNetworkSelfReferences(
  self, world, actorId = undefined, { validateExploration = true } = {},
) {
  const size = world.地牢大小;
  for (const point of [self.position, self.spawnPosition])
    if (point.x >= size || point.y >= size) throw new TypeError('Network player is outside the floor');
  if (self.ending?.active && self.ending.floor !== world.当前层数)
    throw new TypeError('An active ending receipt must belong to the committed floor');
  if (validateExploration && self.exploration != null)
    validatePlayerExploration(self.exploration, world, actorId);
  const lastPage = Math.min(
    self.equipmentPageLimit - 1,
    Math.max(0, Math.ceil(self.inventoryCapacity / self.equipmentPageSize) - 1),
  );
  if (self.equipmentPage > lastPage) throw new TypeError('Network equipment page is outside its limit');
  for (const entry of self.equipment)
    if (
      entry.slot < 1 ||
      entry.slot > Math.max(self.equipmentCapacity, self.equipmentPageSize * self.equipmentPageLimit)
    )
      throw new TypeError('Network equipment slot is outside its limit');
  for (const index of self.summons)
    if (!world.所有怪物[index]) throw new TypeError('Network summon reference is unresolved');
}

/** Restore one owned graph without invoking equip, use, source, binding or status-tick callbacks. */
export function prepareNetworkPrivateGraph(codec, self, actor, previous = new Map()) {
  const { types } = codec.ports;
  const items = new Map();
  for (const record of self.items) {
    if (record.类名 === 'Object') throw new TypeError('A floor placeholder cannot be a private item');
    const item = codec.decodeItem(record);
    // The roster includes pets left on other floors. Only old packets omit their floor.
    if (item instanceof types.宠物) item.层数 = record.配置?.层数 ?? codec.ports.world.当前层数;
    const old = previous.get(record.唯一标识符串);
    if (old) {
      assertItemOwner(actor, old);
      if (old.constructor !== item.constructor) throw new TypeError('Private network identity changed type');
      copyItemContext(old, item);
    }
    items.set(record.唯一标识符串, item);
  }
  const requireItem = (id) => {
    const item = items.get(id);
    if (!item) throw new TypeError(`Private network reference is unresolved: ${id}`);
    return item;
  };
  const inventory = new Map(
    self.inventory.map((id) => {
      const item = requireItem(id);
      return [item.唯一标识, item];
    }),
  );
  const equipped = new Set();
  const equipment = new Map(
    self.equipment.map(({ slot, id }) => {
      const item = requireItem(id);
      if (!inventory.has(item.唯一标识) || equipped.has(id))
        throw new TypeError('Equipment must reference one inventory item');
      equipped.add(id);
      item.已装备 = true;
      item.装备槽位 = slot;
      return [slot, item];
    }),
  );
  for (const [id, item] of items)
    if (!equipped.has(id)) {
      item.已装备 = false;
      item.装备槽位 = null;
    }
  const pets = self.pets.map((id) => {
    const pet = requireItem(id);
    if (!(pet instanceof types.宠物)) throw new TypeError('Active pet reference does not name a pet');
    pet.是否已放置 = true;
    return pet;
  });
  for (const pet of items.values()) {
    if (!(pet instanceof types.宠物)) continue;
    if (!pets.includes(pet)) pet.是否已放置 = false;
    const slots = {};
    for (const [slot, id] of Object.entries(pet.自定义数据.get('装备标识') || {})) {
      if (validatePetEquipmentSlot(pet, slot)) throw new TypeError('Invalid network pet equipment slot');
      const item = id == null ? null : requireItem(id);
      if (item && (!canEquipPetItem(slot, item, types) || equipped.has(id)))
        throw new TypeError('Invalid or multiply equipped network pet item');
      if (item) {
        equipped.add(id);
        item.是否隐藏 = true;
      }
      slots[slot] = item;
    }
    pet.自定义数据.set('装备', slots);
    pet.自定义数据.delete('装备记录');
  }
  const source = (record) => (record.来源标识符串 ? requireItem(record.来源标识符串) : null);
  const statuses = self.statuses.map((record) =>
    record.armorCharges === undefined
      ? codec.makeStatus(record, actor, source(record))
      : codec.makeStatus(record, actor, source(record), requireItem),
  );
  const petStatuses = new WeakMap();
  for (const record of self.petStatuses) {
    const pet = requireItem(record.pet);
    if (!(pet instanceof types.宠物)) throw new TypeError('Pet status reference does not name a pet');
    petStatuses.set(pet, codec.makeStatus(record, pet, source(record)));
  }
  const scrolls = new Set(
    self.scrolls.map((id) => {
      const item = requireItem(id);
      if (!(item instanceof types.卷轴类))
        throw new TypeError('Active scroll reference does not name a scroll');
      return item;
    }),
  );
  const reserved = new Set();
  const fusion = self.fusion.items.map((id, index) => {
    if (id === null) {
      if (self.fusion.sessionId && self.fusion.gold[index] !== 0)
        throw new TypeError('An empty fusion slot cannot hold gold');
      return null;
    }
    if (reserved.has(id) || self.inventory.includes(id) || self.pets.includes(id) || equipped.has(id))
      throw new TypeError('Fusion material cannot also belong to another slot');
    reserved.add(id);
    const material = requireItem(id);
    if (self.fusion.sessionId) {
      const gold = material instanceof types.金币;
      if (
        material.是否隐藏 ||
        !Number.isSafeInteger(material.堆叠数量) ||
        material.堆叠数量 <= 0 ||
        (gold
          ? self.fusion.gold[index] !== material.堆叠数量 || material.堆叠数量 > material.最大堆叠数量
          : self.fusion.gold[index] !== 0 || material.堆叠数量 !== 1)
      )
        throw new TypeError('Invalid reserved fusion quantity');
      if (scrolls.has(material)) throw new TypeError('Active scroll cannot be a fusion material');
    }
    return material;
  });
  let fusionPreview = null;
  if (self.fusion.preview) {
    const id = self.fusion.preview.id;
    if (
      reserved.has(id) ||
      self.inventory.includes(id) ||
      self.pets.includes(id) ||
      equipped.has(id) ||
      self.scrolls.includes(id) ||
      [...self.statuses, ...self.petStatuses].some((status) => status.来源标识符串 === id)
    )
      throw new TypeError('A fusion preview cannot also be an owned gameplay item');
    fusionPreview = requireItem(id);
  }
  return {
    items,
    inventory,
    equipment,
    statuses,
    petStatuses,
    pets,
    scrolls,
    fusion,
    fusionPreview,
    gold: self.fusion.gold.slice(),
  };
}
