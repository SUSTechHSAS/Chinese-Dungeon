import { assertItemOwner } from './ownership.js';

/** Terrain contact is distinct from acquiring a collectible armor instance. */
export function touchShrub(item, entrant, { actor, ports }) {
  assertItemOwner(actor, item);
  if (entrant === actor || entrant === '玩家') {
    ports.effects.getDamageActor(actor).call(void 0, item.自定义数据.get('伤害'), item.名称);
    assertItemOwner(actor, item);
    ports.effects.getLog(actor).call(void 0, '你被灌木丛划伤了！', '错误');
  }
  return false;
}

/** Unlike the base thorns enchantment, shrubs also retaliate against cactus monsters. */
export function retaliateShrub(item, source, { actor, ports }) {
  assertItemOwner(actor, item);
  if (source instanceof ports.types.monster) {
    const damage = item.自定义数据.get('反伤');
    const receiveDamage = ports.effects.getTargetDamage(actor, source);
    assertItemOwner(actor, item);
    Reflect.apply(receiveDamage, source, [damage, '荆棘']);
    assertItemOwner(actor, item);
    ports.effects
      .getLog(actor)
      .call(void 0, `${item.名称} 的荆棘对 ${source.类型} 造成了 ${damage} 点伤害！`, '成功');
  }
}

/** A terrain shrub clears its cell marker, but does not run inventory/timer removal. */
export function removeShrub(item, { actor, ports }) {
  const { world, data, effects } = ports;
  assertItemOwner(actor, item);
  if (item.x !== null && item.y !== null && world.dungeon[item.y]?.[item.x]?.关联物品 === item) {
    world.dungeon[item.y][item.x].关联物品 = null;
    if (world.dungeon[item.y][item.x].类型 === data.cellTypes.物品) {
      world.dungeon[item.y][item.x].类型 = null;
    }
  }
  assertItemOwner(actor, item);
  effects.getRender(actor).call(void 0);
}
