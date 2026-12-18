export function selectWishingWellItems(actor, ports) {
  return [...actor.inventory.values()].filter(
    (item) =>
      !item.已装备 &&
      !item.是否隐藏 &&
      (item instanceof ports.getWeaponType() || item instanceof ports.getArmorType()),
  );
}

export function createWishingWellTradeAction(items, data, getRandom) {
  const item = items[Math.floor(getRandom() * items.length)];
  return {
    type: 'wishingWellTradeAction',
    itemId: item.唯一标识.toString(),
    wellId: data.data.id,
    wellX: data.data.x,
    wellY: data.data.y,
    isMapObject: data.data.mapObject,
  };
}
