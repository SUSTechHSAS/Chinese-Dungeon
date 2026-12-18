import { assertItemOwner } from '../items/ownership.js';
import { getMoveDirection } from '../world/grid-geometry.js';

/** Wall mutation precedes movement, including frozen/constrained attempts. */
export function digMovementWall(actor, movement, terrain, effects) {
  const { dx, dy } = movement;
  const x = actor.position.x + Math.sign(dx);
  const y = actor.position.y + Math.sign(dy);
  if (actor.attributes.能挖掘墙壁 && (dx !== 0 || dy !== 0) && !terrain.survivalChallenge) {
    if (x >= 0 && x < terrain.size && y >= 0 && y < terrain.size) {
      const cell = terrain.dungeon[y]?.[x];
      if (cell && cell.背景类型 === terrain.cellTypes.墙壁) {
        if (effects.getSpendEnergy(actor).call(void 0, 5)) {
          cell.背景类型 = terrain.dungeon[actor.position.y][actor.position.x].背景类型;
          effects.getRebuildWalls(actor).call(void 0);
        } else {
          effects.getNotify(actor).call(void 0, '能量不足，无法挖掘！', '错误');
          return false;
        }
      }
    }
  }
  return true;
}

export function canPushBoxAcross(source, destination, dx, dy, pressureSwitch, boxGoal) {
  if (!destination) return false;
  const occupant = destination.关联物品;
  if (occupant &&
      !(typeof pressureSwitch === 'function' && occupant instanceof pressureSwitch) &&
      !(typeof boxGoal === 'function' && occupant instanceof boxGoal)) return false;
  if (dx && (source.墙壁?.[dx > 0 ? '右' : '左'] || destination.墙壁?.[dx > 0 ? '左' : '右'])) return false;
  if (dy && (source.墙壁?.[dy > 0 ? '下' : '上'] || destination.墙壁?.[dy > 0 ? '上' : '下'])) return false;
  if (dx && dy && (source.isChallengeOneWay || destination.isOneWay || destination.isChallengeOneWay)) return false;
  const heading = getMoveDirection(0, 0, dx, dy);
  return (!source.isChallengeOneWay || source.oneWayAllowedDirection === heading) &&
    (!(destination.isOneWay || destination.isChallengeOneWay) || destination.oneWayAllowedDirection === heading);
}

function pushMovementBox(actor, targetX, targetY, terrain, types, effects) {
  const source = terrain.dungeon[targetY]?.[targetX];
  if (!(source?.关联物品 instanceof types.box)) return true;
  const x = targetX + (targetX - actor.position.x);
  const y = targetY + (targetY - actor.position.y);
  if (!effects.getPositionAvailable(actor).call(void 0, x, y, false)) return false;
  const destination = terrain.dungeon[y]?.[x];
  if (!canPushBoxAcross(source, destination, x - targetX, y - targetY, types.pressureSwitch, types.boxGoal))
    return false;
  const box = source.关联物品;
  const covered = box.自定义数据.get('被压物品');
  if (covered) {
    source.关联物品 = covered;
    source.类型 = terrain.cellTypes.物品;
    if (covered instanceof types.pressureSwitch) {
      Reflect.apply(effects.getTriggerPressureSwitch(actor, covered), covered, [false]);
    }
    box.自定义数据.set('被压物品', null);
  } else {
    source.关联物品 = null;
    if (source.类型 === terrain.cellTypes.物品) source.类型 = null;
  }
  const occupant = destination.关联物品;
  if (occupant instanceof types.pressureSwitch) {
    box.自定义数据.set('被压物品', occupant);
    destination.关联物品 = box;
    destination.类型 = terrain.cellTypes.物品;
    Reflect.apply(effects.getTriggerPressureSwitch(actor, occupant), occupant, [true]);
  } else if (occupant instanceof types.boxGoal) {
    destination.关联物品 = null;
    if (destination.类型 === terrain.cellTypes.物品) destination.类型 = null;
    destination.颜色索引 = source.颜色索引;
  } else {
    destination.关联物品 = box;
    destination.类型 = terrain.cellTypes.物品;
    destination.颜色索引 = source.颜色索引;
  }
  source.颜色索引 = terrain.colors.length;
  box.x = x;
  box.y = y;
  const roomId = terrain.roomMap[y]?.[x];
  if (roomId != null && roomId !== -1) effects.getCheckBoxPuzzle(actor).call(void 0, roomId);
  return true;
}

/** A landing interruption moves the actor but deliberately does not settle a step. */
export function advanceMovement(actor, movement, terrain, types, effects) {
  let remainingSteps = movement.remainingSteps;
  let moved = 0;
  const oldX = actor.position.x;
  const oldY = actor.position.y;
  while (
    remainingSteps > 0 &&
    !(movement.frozen || movement.constrained) &&
    (actor.position.x !== movement.x || actor.position.y !== movement.y)
  ) {
    const x = actor.position.x + Math.sign(movement.dx);
    const y = actor.position.y + Math.sign(movement.dy);
    const cell = terrain.dungeon[y]?.[x];
    // Keep the otherwise-unused lookup: proxies/getters may observe it.
    const currentCell = terrain.dungeon[actor.position.y]?.[actor.position.x];
    if (!effects.getCanMove(actor).call(void 0, actor.position.x, actor.position.y, x, y)) break;
    if (!cell) return { missingCell: true };
    if (
      currentCell?.isChallengeOneWay ||
      (cell.isOneWay && [terrain.cellTypes.门, terrain.cellTypes.上锁的门].includes(cell.背景类型))
    ) {
      const direction = effects.getMoveDirection(actor).call(void 0, actor.position.x, actor.position.y, x, y);
      if (currentCell?.isChallengeOneWay && direction !== currentCell.oneWayAllowedDirection) break;
      if (cell.isOneWay && direction !== cell.oneWayAllowedDirection) break;
    }
    const previousX = actor.position.x;
    const previousY = actor.position.y;
    // Admission to the box cell is not proof that its destination is empty. A blocked
    // push must stop both ordinary and native players before moving into the box.
    if (!pushMovementBox(actor, x, y, terrain, types, effects)) break;
    actor.position.x = x;
    actor.position.y = y;
    if (effects.getLanding(actor).call(void 0, previousX, previousY, x, y)) break;
    moved++;
    remainingSteps--;
    if (actor.activeScrolls.size > 0 && moved > 0) {
      actor.activeScrolls.forEach((scroll) => {
        assertItemOwner(actor, scroll);
        const consume = effects.getConsumeScroll(actor, scroll);
        assertItemOwner(actor, scroll);
        Reflect.apply(consume, scroll, []);
      });
    }
    if (moved > 0) {
      effects.playMovementSound(actor);
      effects.getGameEvent(actor).call(void 0, '玩家移动', { x: actor.position.x, y: actor.position.y });
    }
  }
  return { oldX, oldY, moved };
}
