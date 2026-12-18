import { assertItemOwner } from '../items/ownership.js';

/** Inventory and active scrolls belong to the acting player, not the local view. */
export function updateWeaponCooldowns(actor, ports) {
  const accelerated = actor.activeScrolls.has(
    Array.from(actor.activeScrolls).find((item) => {
      assertItemOwner(actor, item);
      const matches = item instanceof ports.getTimeScrollType();
      assertItemOwner(actor, item);
      return matches;
    }),
  );
  const reduction = accelerated ? 2 : 1;

  actor.inventory.forEach((item) => {
    assertItemOwner(actor, item);
    if (
      (item.类型 === '武器' || item instanceof ports.getGrapplingHookType()) &&
      item.自定义数据.get('冷却剩余') > 0
    ) {
      assertItemOwner(actor, item);
      item.自定义数据.set('冷却剩余', Math.max(0, item.自定义数据.get('冷却剩余') - reduction));
    }
  });
  ports.getRefreshEquipment().call(void 0);
}
