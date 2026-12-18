function requireActor(actor, ports) {
  if (!actor || typeof ports.assertActor !== 'function')
    throw new TypeError('Flare use requires an explicit actor');
  ports.assertActor(actor);
}

/** Advance the shared-world flare light source without acquiring a player. */
export function updateFlareLightSource(item, ports) {
  const remainingTurns = item.自定义数据.get('倒计时');
  if (remainingTurns <= 0) return item.移除自身();
  item.自定义数据.set('倒计时', remainingTurns - 1);
}

/** Remove only this light source's cell/timer identity, then redraw. */
export function removeFlareLightSource(item, ports) {
  if (item.x !== null && item.y !== null) {
    const cell = ports.world.dungeon[item.y]?.[item.x];
    if (cell?.关联物品 === item) {
      cell.关联物品 = null;
      cell.类型 = null;
    }
  }
  ports.world.timers = ports.world.timers.filter((entry) => entry !== item);
  ports.render();
}

/** Place one light source at the selected actor's cell and settle the flare item. */
export function useFlare(item, actor, ports) {
  requireActor(actor, ports);
  if (item.自定义数据.get('耐久') <= 0) return false;

  const lightSource = ports.createLightSource(actor, item.强化);
  lightSource.x = actor.position.x;
  lightSource.y = actor.position.y;
  if (!ports.placeItem(lightSource, actor.position.x, actor.position.y)) return false;
  ports.world.timers.push(lightSource);

  item.自定义数据.set('耐久', item.自定义数据.get('耐久') - 1);
  ports.commitPayment?.(actor, item);
  if (item.自定义数据.get('耐久') <= 0) ports.destroyItem(actor, item.唯一标识, true);
  ports.refreshInventory(actor);
  ports.refreshEquipment(actor);
  ports.notify(actor, '照明弹升空，照亮了周围！', '成功');
  ports.render();
  return true;
}
