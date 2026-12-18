function requireActor(actor, ports) {
  if (actor == null || typeof ports?.assertActor !== 'function')
    throw new TypeError('Planting seed use requires an explicit actor');
  ports.assertActor(actor);
}

/** Place one guardian/ranged plant while keeping the legacy evaluation order. */
export function usePlantingSeed(actor, item, plant, ports) {
  requireActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;

  const findPlacement = ports.getPlacementFinder();
  const position = ports.getPlayerPosition(actor);
  const target = findPlacement.call(void 0, position.x, position.y);
  if (!target) {
    ports.notify(actor, '周围没有合适的地方播种！', '错误');
    return false;
  }

  const Plant = ports.getPlantType(plant);
  const instance = new Plant({ 强化: item.强化, 耐久: item.自定义数据.get('耐久') });
  const placeItem = ports.getPlaceItem();
  if (placeItem.call(void 0, instance, target.x, target.y)) {
    item.堆叠数量--;
    ports.commitPayment?.(actor, item);
    ports.notify(actor, `种下了${plant}！`, '成功');
    return true;
  }
  return false;
}
