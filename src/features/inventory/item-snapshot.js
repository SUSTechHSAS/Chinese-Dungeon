import { assertItemOwner, copyItemContext, getItemOwner } from '../items/ownership.js';

function recordKey(record) {
  const id = record?.唯一标识符串;
  // Invalid/missing wire IDs must not collapse unrelated records into one instance.
  return typeof id === 'string' && id.startsWith('Symbol(') ? id : record;
}

function selectRecords(inventory, equipment) {
  const records = new Map();
  if (inventory) for (const record of inventory) if (record) records.set(recordKey(record), record);
  // Equipment arrives later in the old protocol and supplies the values actually used in combat.
  if (equipment)
    for (const entry of equipment) if (entry.record) records.set(recordKey(entry.record), entry.record);
  return records;
}

function replaceCollection(collection, entries) {
  collection.clear();
  for (const [key, value] of entries) collection.set(key, value);
}

function relinkEntries(entries, replacements, inventoryKeys) {
  return Array.from(entries, ([key, item]) => {
    const next = replacements.get(item) ?? item;
    return [inventoryKeys && next !== item ? next.唯一标识 : key, next];
  });
}

function synchronizeEquipment(inventory, equipment) {
  for (const item of new Set([...inventory.values(), ...equipment.values()])) {
    item.已装备 = false;
    item.装备槽位 = null;
  }
  for (const [slot, item] of equipment) {
    item.已装备 = true;
    item.装备槽位 = slot;
  }
}

/** Retarget existing references only; a snapshot does not replay effects or grant ownership. */
function relinkOngoingEffects(actor, replacements) {
  const compatible = (item) => {
    const next = replacements.get(item);
    if (!next || item.constructor !== next.constructor || getItemOwner(item) !== getItemOwner(next))
      return item;
    return next;
  };
  for (const status of actor.statuses) {
    const source = status.来源;
    const next = compatible(source);
    if (next !== source) status.来源 = next;
  }
  const scrolls = actor.activeScrolls;
  const previousScrolls = [...scrolls];
  const nextScrolls = previousScrolls.map(compatible);
  if (nextScrolls.some((item, index) => item !== previousScrolls[index])) {
    scrolls.clear();
    for (const item of nextScrolls) scrolls.add(item);
  }
}

/** Repoint existing collection/effect references without changing membership or assigning an owner. */
export function relinkPlayerItemReferences(actor, replacements) {
  for (const [previous, next] of replacements) {
    assertItemOwner(actor, previous);
    assertItemOwner(actor, next);
    if (getItemOwner(previous) && getItemOwner(next) !== getItemOwner(previous))
      throw new TypeError('Snapshot cannot replace a bound item without an explicit context');
  }
  for (const [collection, inventoryKeys] of [
    [actor.inventory, true],
    [actor.equipment, false],
  ]) {
    if (![...collection.values()].some((item) => replacements.has(item))) continue;
    replaceCollection(collection, relinkEntries(collection, replacements, inventoryKeys));
  }
  synchronizeEquipment(actor.inventory, actor.equipment);
  relinkOngoingEffects(actor, replacements);
}

/**
 * Apply normalized full-per-field inventory/equipment snapshots to one actor.
 * Omitted fields preserve membership; updated IDs replace matching references in either map.
 * Equipment records win duplicate wire IDs; each selected record is hydrated once.
 * This scope is the player's two collections, not arbitrary world/pet graph reconciliation.
 */
export function applyPlayerItemSnapshot(actor, snapshot, { effects }) {
  const { inventory, equipment } = snapshot;
  if (!inventory && !equipment) return;
  const oldItems = new Set([...actor.inventory.values(), ...actor.equipment.values()]);
  for (const item of oldItems) assertItemOwner(actor, item);
  const records = selectRecords(inventory, equipment);
  const instances = new Map();
  const symbols = new Map();
  const resolveRecord = (record) => {
    const key = recordKey(record);
    if (!instances.has(key)) {
      const item = effects.getRestoreItem(actor).call(void 0, records.get(key) ?? record, symbols);
      assertItemOwner(actor, item);
      instances.set(key, item);
    }
    return instances.get(key);
  };
  const inventoryEntries = inventory ? [] : [...actor.inventory];
  if (inventory)
    for (const record of inventory) {
      const item = resolveRecord(record);
      if (item) inventoryEntries.push([item.唯一标识, item]);
    }
  const equipmentEntries = equipment ? [] : [...actor.equipment];
  if (equipment)
    for (const entry of equipment) {
      const item = entry.record ? resolveRecord(entry.record) : instances.get(entry.id);
      if (item) equipmentEntries.push([entry.slot, item]);
    }
  const byId = new Map([...instances.values()].filter(Boolean).map((item) => [String(item.唯一标识), item]));
  const replacements = new Map();
  for (const item of oldItems) {
    const next = byId.get(String(item.唯一标识));
    if (next) {
      // The server's decoded copy of this actor's own item (same identity) is still unbound; it
      // inherits the item's owner. v1535-era code threw here, so an authoritative snapshot of the
      // player's own inventory was rejected. A copy bound to a different owner is still refused.
      if (getItemOwner(item) && !getItemOwner(next)) copyItemContext(item, next);
      if (getItemOwner(item) && getItemOwner(next) !== getItemOwner(item))
        throw new TypeError('Snapshot cannot replace a bound item without an explicit context');
      replacements.set(item, next);
    }
  }
  const finishPetReferences = effects.preparePetReferences?.(actor, replacements, {
    inventory: new Map(relinkEntries(inventoryEntries, replacements, true)),
    equipment: new Map(relinkEntries(equipmentEntries, replacements, false)),
  });
  // Preserve both Map objects, including the counterpart of a one-field update.
  if (inventory || inventoryEntries.some(([, item]) => replacements.has(item)))
    replaceCollection(actor.inventory, relinkEntries(inventoryEntries, replacements, true));
  if (equipment || equipmentEntries.some(([, item]) => replacements.has(item)))
    replaceCollection(actor.equipment, relinkEntries(equipmentEntries, replacements, false));
  synchronizeEquipment(actor.inventory, actor.equipment);
  relinkOngoingEffects(actor, replacements);
  finishPetReferences?.();
}
