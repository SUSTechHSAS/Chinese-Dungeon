import { nearbyPlacementOffsets } from '../../world/nearby-placement.js';
import { assertItemOwner, getItemOwner } from '../items/ownership.js';

function canReceiveItem(world, x, y) {
  const dungeon = world.dungeon;
  return dungeon === undefined || Boolean(dungeon?.[y]?.[x] && !dungeon[y][x].关联物品);
}

function dropPosition(actor, world, effects) {
  const x = actor.position.x;
  const y = actor.position.y;
  if (canReceiveItem(world, x, y) && effects.getPositionAvailable(actor).call(void 0, x, y, false))
    return { x, y };
  for (const [dx, dy] of nearbyPlacementOffsets) {
    const nextX = actor.position.x + dx;
    const nextY = actor.position.y + dy;
    if (
      nextX >= 0 &&
      nextX < world.size &&
      nextY >= 0 &&
      nextY < world.size &&
      canReceiveItem(world, nextX, nextY) &&
      effects.getPositionAvailable(actor).call(void 0, nextX, nextY) &&
      effects.getCanMove(actor).call(void 0, actor.position.x, actor.position.y, nextX, nextY)
    ) {
      return { x: nextX, y: nextY };
    }
  }
}

export function dropPlayerItem(actor, id, world, effects) {
  const inventory = actor.inventory,
    equipment = actor.equipment,
    attributes = actor.attributes;
  const item = inventory.get(id);
  assertItemOwner(actor, item);
  if (!item) return false;
  const position = dropPosition(actor, world, effects);
  assertItemOwner(actor, item);
  if (!position) {
    effects.getNotify(actor).call(void 0, '周围没有空间丢弃物品！', '错误');
    return false;
  }
  const { x, y } = position;
  const dungeon = world.dungeon,
    row = dungeon?.[y],
    cell = row?.[x],
    owner = getItemOwner(item),
    uid = item.唯一标识,
    quantity = item.堆叠数量,
    slot = item.装备槽位,
    equipped = item.已装备,
    page = actor.equipmentPage,
    oldX = item.x,
    oldY = item.y;
  const ground = cell && { type: cell.类型, color: cell.颜色索引, monster: cell.关联怪物 };
  const current = () =>
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    actor.attributes === attributes &&
    inventory.get(id) === item &&
    item.唯一标识 === uid &&
    item.堆叠数量 === quantity &&
    getItemOwner(item) === owner &&
    item.已装备 === equipped &&
    item.装备槽位 === slot &&
    actor.equipmentPage === page &&
    (dungeon === undefined || (world.dungeon === dungeon && dungeon[y] === row && row?.[x] === cell));
  const rollbackPlacement = () => {
    if (!current()) return;
    // No inventory/equipment mutation has been committed. Remove only this attempt's captured
    // floor source; a different item or a replaced row/world belongs to the later writer.
    if (cell?.关联物品 === item) {
      cell.关联物品 = null;
      if (cell.关联怪物 === ground.monster) {
        cell.类型 = ground.type;
        cell.颜色索引 = ground.color;
      }
    }
    if (item.x === x) item.x = oldX;
    if (item.y === y) item.y = oldY;
  };
  const accepted = Reflect.apply(effects.getOnDrop(actor, item), item, [x, y]);
  assertItemOwner(actor, item);
  if (!accepted || !current() || !canReceiveItem(world, x, y)) return false;
  if (dungeon !== undefined) {
    try {
      // Placement is synchronous. Its native ports do not require inventory removal or unequip;
      // existing pet/exploration transactions retain their own lease and rollback around this call.
      // A refusal must not cancel equipment effects or permanently delete the private source.
      const placed = effects.getPlaceItem(actor).call(void 0, item, x, y);
      assertItemOwner(actor, item);
      if (placed === false || !current() || cell?.关联物品 !== item || item.x !== x || item.y !== y) {
        rollbackPlacement();
        effects.getNotify(actor).call(void 0, '物品未能放到地面，仍保留在背包中。', '错误');
        return false;
      }
    } catch (error) {
      rollbackPlacement();
      throw error;
    }
  }
  inventory.delete(id);
  if (item.已装备) {
    Reflect.apply(effects.getUnequip(actor, item), item, []);
    assertItemOwner(actor, item);
    equipment.delete(item.装备槽位);
    item.已装备 = false;
    item.装备槽位 = null;
  }
  item.是否被丢弃 = true;
  item.isActive = false;
  // Older explicit ports have no floor receipt; preserve their historical call order/return policy.
  if (dungeon === undefined) effects.getPlaceItem(actor).call(void 0, item, x, y);
  effects.getEvent(actor).call(void 0, '玩家丢弃物品', { x, y });
  effects.getRefreshInventory(actor).call(void 0);
  effects.getRefreshEquipment(actor).call(void 0);
  assertItemOwner(actor, item);
  effects
    .getNotify(actor)
    .call(void 0, `丢弃了 ${Reflect.apply(effects.getItemName(actor, item), item, [])}`, '信息');
  if (!effects.easterEggTriggered()) effects.getCheckEasterEgg(actor).call(void 0, x, y, actor);
  effects.hideTooltip(actor);
  effects.getRender(actor).call(void 0);
  return true;
}
