function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

export function moveTombstone(actor, tombstone, ports, takeDamage) {
  const getCell = ports.world.getCell(actor);
  const cell = Reflect.apply(getCell, undefined, [tombstone.y, tombstone.x]);
  if (cell.关联怪物 !== tombstone) takeDamage(999, '玩家');
}

export function attackTombstone(actor, tombstone, ports) {
  tombstone.召唤冷却剩余--;
  if (tombstone.召唤冷却剩余 <= 0) {
    tombstone.召唤冷却剩余 = tombstone.召唤冷却;
    const findPosition = ports.effects.getFindPlacement(actor);
    const position = Reflect.apply(findPosition, undefined, [tombstone.x, tombstone.y]);
    if (position) {
      const GhostServant = ports.types.ghostServant;
      const minion = new GhostServant({ 状态: ports.data.activeMonsterState });
      const placeMonster = ports.effects.getPlaceMonster(actor);
      Reflect.apply(placeMonster, undefined, [minion, position.x, position.y]);
      const planCellEffects = ports.effects.getPlanCellEffects(actor);
      Reflect.apply(planCellEffects, undefined, [[{ x: position.x, y: position.y }], '483D8B']);
    }
  }
  return false;
}

export function damageTombstone(tombstone, damage, source, ports, applyBaseDamage) {
  applyBaseDamage(damage, source);
  if (tombstone.当前生命值 <= 0) {
    if (tombstone.守护者) {
      tombstone.守护者.激活的墓碑列表 = tombstone.守护者.激活的墓碑列表.filter(
        (entry) => entry !== tombstone,
      );
      if (tombstone.守护者.激活的墓碑列表.length === 0) {
        tombstone.守护者.无敌 = false;
        ports.ui.showNotification('所有墓碑已被摧毁，守护者的屏障消失了！', '成功', true);
      }
    }
  }
}
