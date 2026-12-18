import { assertItemOwner } from '../features/items/ownership.js';
import { resolvePetEquipment } from '../features/pets/equipment-references.js';

/**
 * Normal saves use the existing global instance graph (inventory is restored first).
 * Reuse its canonical pet instead of constructing a second active instance. This
 * resets active membership, not inventory membership, and never grants ownership.
 */
export function restoreActivePets(actor, records, { instances, symbols, types, restoreItem }) {
  actor.activePets = [];
  const active = new Set();
  for (const record of records || []) {
    if (!record) continue;
    const id = record.唯一标识符串;
    const hasId = typeof id === 'string' && id.startsWith('Symbol(') && id.endsWith(')');
    let pet = hasId ? instances.get(id) : undefined;
    if (!pet) {
      pet = restoreItem(record, symbols);
      if (!(pet instanceof types.宠物)) continue;
      assertItemOwner(actor, pet);
      if (hasId) instances.set(id, pet);
      // The legacy decoder may reuse one fallback Symbol for multiple missing IDs.
      // An internal object key keeps every decoded pet in the final reference pass.
      else instances.set(pet, pet);
    }
    if (!(pet instanceof types.宠物)) continue;
    assertItemOwner(actor, pet);
    if (!active.has(pet)) {
      active.add(pet);
      actor.activePets.push(pet);
    }
  }
}

/**
 * Run after every floor and merchant has populated the graph, including no-floor saves. An ID
 * missing from the graph is rebuilt from the pet's embedded record when one was saved; `adopt`
 * lets the caller keep a rebuilt item in its owner's inventory, where equipped pet gear lives hidden.
 */
export function restorePetEquipmentReferences(instances, types, { restoreItem, adopt } = {}) {
  for (const pet of new Set(instances.values())) {
    if (pet instanceof types.宠物) {
      const records = pet.自定义数据.get('装备记录') || {};
      pet.自定义数据.delete('装备记录');
      const resolve = (id, slot) => {
        let item = instances.get(id);
        if (!item && restoreItem && records[slot]) {
          item = restoreItem(records[slot]);
          if (item) {
            item.是否隐藏 = true;
            instances.set(id, item);
            adopt?.(pet, item);
          }
        }
        return item;
      };
      pet.自定义数据.set('装备', resolvePetEquipment(pet, resolve, types));
    }
  }
}

/** Serialize each owned pet's single status entry; v1 saves predate this optional field. */
export function serializePetStatuses(actor, items) {
  const pets = new Set([...actor.activePets, ...actor.inventory.values()]);
  const records = [];
  for (const pet of pets) {
    const status = pet && actor.petStatuses?.get(pet);
    const id = status && items.get(pet.唯一标识);
    if (!id) continue;
    records.push({
      宠物标识符串: id,
      类型: status.类型,
      颜色: status.颜色,
      图标: status.图标,
      持续时间: status.持续时间,
      剩余回合: status.剩余回合,
      强度: status.强度,
    });
  }
  return records;
}

/** Run after pets and floors exist; the status constructor registers each entry on its pet. */
export function restorePetStatuses(actor, records, instances, types) {
  for (const record of records || []) {
    const pet = record && instances.get(record.宠物标识符串);
    if (!(pet instanceof types.宠物)) continue;
    new types.状态效果(
      record.类型,
      record.颜色,
      record.图标,
      record.持续时间,
      record.剩余回合,
      null,
      pet,
      record.强度,
    );
  }
}
