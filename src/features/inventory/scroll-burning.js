import { assertItemOwner } from '../items/ownership.js';

/** Scan both owned collections, then resolve each candidate against the live inventory. */
export function burnWoodenScrolls(actor, effects) {
  const candidates = [];
  [...actor.inventory.values(), ...actor.equipment.values()].forEach((item) => {
    assertItemOwner(actor, item);
    if (item instanceof effects.getScrollType() && item.材质 === effects.getWoodMaterial()) {
      candidates.push(item.唯一标识);
    }
  });
  if (candidates.length === 0) return false;
  // Equipment can repeat inventory IDs; missing and already-destroyed entries are skipped here,
  // not while collecting candidates. Even equipment-only candidates still trigger the refreshes.
  candidates.forEach((id) => {
    const item = actor.inventory.get(id);
    if (item) {
      assertItemOwner(actor, item);
      effects
        .getNotify(actor)
        .call(void 0, `${Reflect.apply(effects.getItemName(actor, item), item, [])} 被火焰烧毁了！`, '错误');
      assertItemOwner(actor, item);
      effects.getDestroy(actor).call(void 0, id, true);
    }
  });
  effects.getRefreshInventory(actor).call(void 0);
  effects.getRefreshEquipment(actor).call(void 0);
  return true;
}
