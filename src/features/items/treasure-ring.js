import { assertItemOwner } from './ownership.js';

export function equipTreasureRing(actor, ring, { world, effects }, equipBase) {
  assertItemOwner(actor, ring);
  if (!equipBase()) return false;
  assertItemOwner(actor, ring);
  const activates = ring.自定义数据.get('生效层数') === world.floor && !ring.自定义数据.get('已生成折跃门');
  assertItemOwner(actor, ring);
  if (activates) {
    const activate = effects.getActivate(actor, ring);
    assertItemOwner(actor, ring);
    Reflect.apply(activate, ring, []);
    assertItemOwner(actor, ring);
  }
  Reflect.apply(effects.getRefreshEquipment(actor), void 0, []);
  return true;
}

export function unequipTreasureRing(actor, ring, { effects }) {
  assertItemOwner(actor, ring);
  if (!ring.已装备) return false;
  const indicator = effects.getIndicator(actor);
  assertItemOwner(actor, ring);
  if (indicator) {
    const remove = effects.getRemoveIndicator(actor, indicator);
    assertItemOwner(actor, ring);
    Reflect.apply(remove, indicator, []);
  }
  assertItemOwner(actor, ring);
  actor.equipment.delete(ring.装备槽位);
  ring.已装备 = false;
  ring.装备槽位 = null;
  Reflect.apply(effects.getRefreshEquipment(actor), void 0, []);
  return true;
}

/** Shared portals remain world objects. Only the ring's state and UI selection belong to the actor. */
export function activateTreasureRing(actor, ring, { world, effects }) {
  assertItemOwner(actor, ring);
  const candidates = world.rooms.filter((room) => room.类型?.slice(0, 2) === '房间');
  if (candidates.length === 0) return;
  // v1535 draws against the unfiltered room count; an out-of-range candidate stays undefined.
  const room =
    candidates[Math.floor(Reflect.apply(effects.getRandom(actor), void 0, []) * world.rooms.length)];
  assertItemOwner(actor, ring);
  const Portal = effects.getPortalType(actor);
  assertItemOwner(actor, ring);
  const portal = new Portal({ 目标房间: world.rooms.find((entry) => entry.类型?.slice(0, 2) === '隐藏') });
  assertItemOwner(actor, ring);
  const place = effects.getPlaceInRoom(actor);
  assertItemOwner(actor, ring);
  const placed = Reflect.apply(place, void 0, [portal, room, world.itemCellType, false, true]);
  assertItemOwner(actor, ring);
  if (placed) {
    ring.自定义数据.set('已生成折跃门', true);
    ring.自定义数据.set('折跃门位置', { x: portal.x, y: portal.y });
    Reflect.apply(effects.getUpdateIndicators(actor), void 0, []);
  }
}
