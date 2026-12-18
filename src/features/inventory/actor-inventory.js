import { assertItemOwner } from '../items/ownership.js';

function requireInventoryOwner(actor, items) {
  items.forEach((item) => assertItemOwner(actor, item));
  return items;
}

function selectInventoryVisibility(actor, items, hidden) {
  return requireInventoryOwner(actor, items).filter((item) => {
    assertItemOwner(actor, item);
    const isHidden = item.是否隐藏;
    assertItemOwner(actor, item);
    return hidden ? isHidden : !isHidden;
  });
}

function isReferencedStack(actor, item) {
  return (
    item.已装备 ||
    item.激活中 ||
    (actor.equipment && [...actor.equipment.values()].includes(item)) ||
    actor.statuses?.some((status) => status.来源 === item)
  );
}

/** Sort one actor's inventory without a runtime, network session or UI dependency. */
export function sortPlayerInventory(actor, silent = false, ports) {
  const items = selectInventoryVisibility(actor, [...actor.inventory.values()], false);
  items.sort((a, b) => {
    assertItemOwner(actor, a);
    assertItemOwner(actor, b);
    if (b.品质 !== a.品质) return b.品质 - a.品质;
    return 0;
  });

  const merged = [];
  while (items.length > 0) {
    const current = items.shift();
    assertItemOwner(actor, current);
    for (const target of merged) {
      assertItemOwner(actor, target);
      assertItemOwner(actor, current);
      if (
        target.名称 === current.名称 &&
        target.品质 === current.品质 &&
        target.强化 === current.强化 &&
        target.最大堆叠数量 > 1 &&
        target.堆叠数量 < target.最大堆叠数量 &&
        target.比较自定义数据(current.自定义数据)
      ) {
        // A custom comparison can bind an initially unbound item before merging it.
        assertItemOwner(actor, target);
        assertItemOwner(actor, current);
        // Keep live equipment/effect references valid. Such a stack may receive items,
        // but sorting must never drain it into a different instance and remove its ID.
        if (isReferencedStack(actor, current)) continue;
        assertItemOwner(actor, current);
        assertItemOwner(actor, target);
        const space = target.最大堆叠数量 - target.堆叠数量;
        const transfer = Math.min(space, current.堆叠数量);
        target.堆叠数量 += transfer;
        current.堆叠数量 -= transfer;
      }
      assertItemOwner(actor, current);
      if (current.堆叠数量 <= 0) break;
    }
    assertItemOwner(actor, current);
    if (current.堆叠数量 > 0) merged.push(current);
  }

  const hidden = selectInventoryVisibility(actor, [...actor.inventory.values()], true);
  requireInventoryOwner(actor, [...merged, ...hidden]);
  actor.inventory.clear();
  ports.refreshInventory();
  // Keep live inventory reads: refreshing can replace the actor's inventory.
  merged.forEach((item) => {
    assertItemOwner(actor, item);
    actor.inventory.set(item.唯一标识, item);
  });
  hidden.forEach((item) => {
    assertItemOwner(actor, item);
    actor.inventory.set(item.唯一标识, item);
  });
  ports.refreshInventory();
  if (!silent) ports.notify('背包已整理并合并！', '成功');
}
