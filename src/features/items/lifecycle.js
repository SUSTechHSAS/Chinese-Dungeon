/** Item timer bookkeeping belongs to its owner's world, notifications to its effects. */
export function advanceItemCountdown(actor, item, { world, types, effects }) {
  if (item.自定义数据.has('静默回合')) {
    const remaining = item.自定义数据.get('静默回合');
    if (remaining > 0) {
      item.自定义数据.set('静默回合', remaining - 1);
    } else {
      item.自定义数据.delete('静默回合');
      let hasOtherTimedEffect = false;
      if (item.自定义数据.has('倒计时') && item.自定义数据.get('倒计时') !== -1) hasOtherTimedEffect = true;
      if (
        item instanceof types.weapon &&
        item.自定义数据.has('冷却剩余') &&
        item.自定义数据.get('冷却剩余') > 0
      ) {
        hasOtherTimedEffect = true;
      }
      if (!hasOtherTimedEffect)
        world.timers = world.timers.filter((timer) => timer.唯一标识 !== item.唯一标识);
      effects
        .getLog(actor)
        .call(void 0, `${Reflect.apply(effects.getItemName(actor, item), item, [])} 已经晾干了。`, '成功');
      effects.getRefreshInventory(actor).call(void 0);
      effects.getRefreshEquipment(actor).call(void 0);
    }
    return false;
  }
  return true;
}

/** Remove only this exact placed instance, but timers retain the old ID-based policy. */
export function removeItemFromWorld(item, world) {
  if (item.x !== null && item.y !== null && world.dungeon[item.y]?.[item.x]?.关联物品 === item) {
    world.dungeon[item.y][item.x].关联物品 = null;
  }
  world.timers = world.timers.filter((timer) => timer.唯一标识 !== item.唯一标识);
}
