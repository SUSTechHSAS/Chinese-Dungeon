import { assertItemOwner, getItemOwner } from '../items/ownership.js';
import { getStatusContext } from '../player/actor-status-effect.js';
import { relinkPlayerItemReferences } from '../inventory/item-snapshot.js';
import { resolvePetEquipment } from './equipment-references.js';

const wireId = (record) => {
  const id = record?.唯一标识符串;
  return typeof id === 'string' && id.startsWith('Symbol(') && id.endsWith(')') ? id : undefined;
};
const isPet = (item, types) => !!item && item instanceof types.宠物;
const compatible = (previous, next) =>
  previous &&
  next &&
  previous.constructor === next.constructor &&
  getItemOwner(previous) === getItemOwner(next);

/** Only an existing active world instance is authoritative; inventory alone never supplies it. */
export function findActivePetForRecord(actor, record, types, constructors = types) {
  const id = wireId(record);
  if (!id) return undefined;
  const pet = (actor.activePets || []).find((item) => isPet(item, types) && String(item.唯一标识) === id);
  if (!pet) return undefined;
  assertItemOwner(actor, pet);
  if (pet.constructor !== constructors[record.类名])
    throw new TypeError('Active pet and inventory record disagree on their entity type');
  return pet;
}

function checkStatusOwner(actor, status) {
  const context = getStatusContext(status);
  if (context && context.actor !== actor) throw new TypeError('Pet status belongs to another actor');
}

function planStatusTargets(actor, replacements, types) {
  const moves = [],
    occupied = new Map();
  for (const [previous, next] of replacements) {
    if (previous === next || (!isPet(previous, types) && !isPet(next, types))) continue;
    assertItemOwner(actor, previous);
    assertItemOwner(actor, next);
    if (!compatible(previous, next)) throw new TypeError('Pet replacement changes its type or owner');
    const status = actor.petStatuses?.get(previous);
    if (!status) continue;
    checkStatusOwner(actor, status);
    if (status.关联怪物 !== previous) throw new TypeError('Pet status target does not match its map key');
    const existing = occupied.get(next) || actor.petStatuses.get(next);
    if (existing && existing !== status) throw new TypeError('Conflicting pet statuses cannot be merged');
    occupied.set(next, status);
    moves.push({ previous, next, status });
  }
  return moves;
}

function planStatusSources(actor, pets, replacements) {
  const statuses = new Set(actor.statuses || []);
  for (const pet of pets) {
    const status = actor.petStatuses?.get(pet);
    if (status) statuses.add(status);
  }
  const changes = [];
  for (const status of statuses) {
    const source = status.来源,
      next = replacements.get(source);
    if (next && next !== source && compatible(source, next)) {
      checkStatusOwner(actor, status);
      changes.push({ status, next });
    }
  }
  return changes;
}

function equipmentReferences(actor, previousPets, collections, replacements) {
  const byId = new Map(collections.filter(Boolean).map((item) => [String(item.唯一标识), item]));
  const references = new Map(replacements);
  for (const pet of previousPets) {
    for (const item of Object.values(pet.自定义数据.get('装备') || {})) {
      if (!item) continue;
      assertItemOwner(actor, item);
      if (item.唯一标识 == null) continue;
      const id = String(item.唯一标识);
      const next = byId.get(id) ?? references.get(item);
      if (next && next !== item) {
        assertItemOwner(actor, next);
        if (!compatible(item, next))
          throw new TypeError('Pet equipment replacement changes its type or owner');
        references.set(item, next);
      } else if (!next) {
        // A deployed pet's live gear remains a known graph root even outside inventory.
        // Retain its context for unresolved same-ID references; a different wire ID may replace it.
        byId.set(id, item);
      }
    }
  }
  return { byId, references };
}

function planEquipment(actor, pets, { byId, references }, types) {
  const changes = [];
  for (const pet of pets) {
    assertItemOwner(actor, pet);
    let equipment;
    if (pet.自定义数据.has('装备标识')) {
      equipment = resolvePetEquipment(
        pet,
        (id) => {
          const item = byId.get(id);
          assertItemOwner(actor, item);
          return item;
        },
        types,
      );
    } else {
      // Live pets may still have direct equipment references, not a serialized reference table.
      equipment = { ...pet.自定义数据.get('装备') };
      for (const [slot, item] of Object.entries(equipment)) {
        assertItemOwner(actor, item);
        const next = references.get(item);
        if (next && compatible(item, next)) equipment[slot] = next;
      }
    }
    changes.push({ pet, equipment });
  }
  return changes;
}

/** Validate/plan the finite local graph before any replacement mutation; no effects are replayed. */
export function preparePetReferences(actor, replacements, { types, animations }, projected = {}) {
  const inventory = projected.inventory ?? actor.inventory;
  const equipment = projected.equipment ?? actor.equipment;
  const activePets = projected.activePets ?? actor.activePets ?? [];
  const collections = [...inventory.values(), ...equipment.values(), ...activePets];
  const pets = new Set(collections.filter((item) => isPet(item, types)));
  const previousPets = new Set(
    [...(actor.activePets || []), ...replacements.keys(), ...pets].filter((item) => isPet(item, types)),
  );
  const equipmentLinks = equipmentReferences(actor, previousPets, collections, replacements);
  const targets = planStatusTargets(actor, equipmentLinks.references, types);
  const sources = planStatusSources(actor, previousPets, equipmentLinks.references);
  const gear = planEquipment(actor, pets, equipmentLinks, types);
  const motions = [];
  for (const [previous, next] of replacements) {
    if (
      previous !== next &&
      isPet(previous, types) &&
      compatible(previous, next) &&
      animations?.has(previous)
    )
      motions.push({ previous, next, state: animations.get(previous) });
  }
  return () => {
    for (const { previous, next, status } of targets) {
      actor.petStatuses.delete(previous);
      actor.petStatuses.set(next, status);
      status.关联怪物 = next;
    }
    for (const { status, next } of sources) if (status.来源 !== next) status.来源 = next;
    for (const { pet, equipment: slots } of gear) pet.自定义数据.set('装备', slots);
    for (const { previous, next, state } of motions) {
      if (!animations.has(next)) animations.set(next, state);
      animations.delete(previous);
    }
  };
}

function restoreActiveRecords(actor, records, types, effects) {
  const selected = new Map();
  for (const record of records)
    if (record) {
      const key = wireId(record) ?? record;
      const previous = selected.get(key);
      if (previous && previous.类名 !== record.类名)
        throw new TypeError('Duplicate active pet records disagree on their entity type');
      selected.set(key, record);
    }
  const restored = new Map(),
    symbols = new Map(),
    pets = [],
    byId = new Map();
  for (const record of records) {
    const key = wireId(record) ?? record;
    if (!restored.has(key)) {
      const pet = effects.getRestoreItem(actor).call(void 0, selected.get(key) ?? record, symbols);
      if (pet && !isPet(pet, types)) throw new TypeError('Active pet record did not restore a pet');
      assertItemOwner(actor, pet);
      restored.set(key, pet);
    }
    const pet = restored.get(key);
    // Preserve the old null-decoder behavior and, importantly, every duplicate index occurrence.
    if (pet) {
      pets.push(pet);
      const id = wireId(record);
      if (id) byId.set(id, pet);
    }
  }
  return { pets, byId };
}

/** Full active membership snapshot. World records, not older inventory copies, own pet state. */
export function applyActivePetSnapshot(actor, records, scope) {
  if (!records) return;
  const { types, effects } = scope;
  const previous = new Set([
    ...(actor.activePets || []),
    ...actor.inventory.values(),
    ...actor.equipment.values(),
  ]);
  for (const item of previous) assertItemOwner(actor, item);
  const { pets, byId } = restoreActiveRecords(actor, records, types, effects);
  if (pets.length === 0) {
    actor.activePets = pets;
    return;
  }
  const replacements = new Map();
  for (const item of previous) {
    const next = byId.get(String(item.唯一标识));
    if (!next) continue;
    if (!isPet(item, types) || !compatible(item, next))
      throw new TypeError('Active pet replacement changes its type or owner');
    replacements.set(item, next);
  }
  const inventory = new Map(
    [...actor.inventory].map(([key, item]) => {
      const next = replacements.get(item);
      return next ? [next.唯一标识, next] : [key, item];
    }),
  );
  const equipment = new Map([...actor.equipment].map(([key, item]) => [key, replacements.get(item) ?? item]));
  const finish = preparePetReferences(actor, replacements, scope, { inventory, equipment, activePets: pets });
  // No binding, recall, status removal or equipment callbacks: only explicit graph edges move.
  for (const pet of pets) pet.是否已放置 = true;
  if (replacements.size) relinkPlayerItemReferences(actor, replacements);
  actor.activePets = pets;
  finish();
}
