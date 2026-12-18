import { isPlayerContext } from './context.js';

function assertPorts(ports) {
  if (!ports || !isPlayerContext(ports.actor))
    throw new TypeError('Mercenary travel requires an explicit player actor');
  if (!ports.world || !ports.types || !ports.data || !ports.effects)
    throw new TypeError('Mercenary travel ports are required');
}

function effect(ports, name) {
  const getter = ports.effects[name];
  if (typeof getter !== 'function') throw new TypeError(`Missing mercenary travel capability: ${name}`);
  const callback = getter(ports.actor);
  if (typeof callback !== 'function') throw new TypeError(`Invalid mercenary travel capability: ${name}`);
  return callback;
}

/** Detach only active mercenaries owned by the selected actor before a floor swap. */
export function detachFollowingMercenaries(ports) {
  assertPorts(ports);
  const carried = [];
  if (ports.actor.summons.length > 0) {
    for (let index = ports.actor.summons.length - 1; index >= 0; index--) {
      const mercenary = ports.actor.summons[index];
      if (!(mercenary instanceof ports.types.佣兵单位)) continue;
      if (mercenary.跟随层数 > 0) {
        mercenary.跟随层数--;
        carried.push(mercenary);
        ports.world.所有怪物 = ports.world.所有怪物.filter((monster) => monster !== mercenary);
        const cell = ports.world.地牢[mercenary.y][mercenary.x];
        if (cell.关联怪物 === mercenary) {
          cell.关联怪物 = null;
          cell.类型 = null;
        }
        ports.actor.summons.splice(index, 1);
      } else {
        Reflect.apply(effect(ports, 'getNotify'), undefined, ['佣兵的契约已结束，离开了队伍。', '信息']);
      }
    }
  }
  return carried;
}

/** Reinsert carried mercenaries after the cached floor has become authoritative. */
export function scheduleMercenaryArrival(ports, carried) {
  assertPorts(ports);
  if (!Array.isArray(carried) || carried.length === 0) return;
  const schedule = effect(ports, 'getSchedule');
  Reflect.apply(schedule, undefined, [
    () => {
      carried.forEach((mercenary) => {
        const findPlacement = effect(ports, 'getFindPlacement');
        const placement = Reflect.apply(findPlacement, undefined, [
          ports.actor.position.x,
          ports.actor.position.y,
        ]);
        if (!placement) return;
        mercenary.x = placement.x;
        mercenary.y = placement.y;
        mercenary.房间ID = ports.world.房间地图[placement.y][placement.x];
        ports.world.所有怪物.push(mercenary);
        ports.actor.summons.push(mercenary);
        ports.world.地牢[placement.y][placement.x].类型 = ports.data.单元格类型.怪物;
        ports.world.地牢[placement.y][placement.x].关联怪物 = mercenary;
      });
      Reflect.apply(effect(ports, 'getUpdateIndicators'), undefined, []);
    },
    500,
  ]);
}

/** Select a requested arrival cell, falling back to the cached floor's saved position. */
export function placeActorOnCachedFloor(ports, floorData, target) {
  assertPorts(ports);
  const positionAvailable = effect(ports, 'getPositionAvailable');
  if (target && Reflect.apply(positionAvailable, undefined, [target.x, target.y, false])) {
    ports.actor.position.x = target.x;
    ports.actor.position.y = target.y;
  } else {
    ports.actor.position.x = floorData.玩家位置.x;
    ports.actor.position.y = floorData.玩家位置.y;
  }
}
