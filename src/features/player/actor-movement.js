import { getActiveEquipment } from './equipment-query.js';
import { digMovementWall, advanceMovement } from './actor-movement-steps.js';
import { useMovementPortal, activateMovementEquipment, dropMovementItem } from './actor-movement-effects.js';

/** Query only the selected actor; equipment is re-enumerated for each legacy pass. */
export function getActorMovementSteps(actor, terrain, types) {
  if (actor.statuses.some((status) => status.类型 === '缓慢')) return 1;
  let steps = Number(actor.attributes.移动步数);
  const cell = terrain.dungeon[actor.position.y]?.[actor.position.x];
  if (cell?.环境 === terrain.environments.水) {
    const shoes = getActiveEquipment(actor).find((item) => item instanceof types.waterShoes);
    if (shoes) steps += shoes.强化 ? 2 : 1;
  }
  getActiveEquipment(actor).forEach((item) => {
    if (item instanceof types.horse && !item.自定义数据.get('休眠中')) steps += 1;
  });
  return steps;
}

function interactWithFence(actor, dx, dy, terrain, types, effects) {
  const x = actor.position.x + Math.sign(dx);
  const y = actor.position.y + Math.sign(dy);
  if (x >= 0 && x < terrain.size && y >= 0 && y < terrain.size) {
    const cell = terrain.dungeon[y][x];
    // A (0, 0) startup refresh is not a step into the fence on the spawn tile.
    if (cell?.关联物品 instanceof types.fence && (dx !== 0 || dy !== 0)) {
      const item = cell.关联物品;
      Reflect.apply(effects.getInteract(actor, item), item, []);
      return true;
    }
  }
  return false;
}

function disorientMovement(actor, dx, dy, slow, effects) {
  effects.getLog(actor).call(void 0, '你晕头转向，胡乱移动！', '警告');
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
  ];
  const available = directions.filter((direction) =>
    effects
      .getCanMove(actor)
      .call(
        void 0,
        actor.position.x,
        actor.position.y,
        actor.position.x + direction.dx,
        actor.position.y + direction.dy,
      ),
  );
  if (available.length > 0) {
    const direction = available[Math.floor(effects.getRandom(actor).call(void 0) * available.length)];
    dx = direction.dx;
    dy = direction.dy;
  } else {
    dx = 0;
    dy = 0;
  }
  dx *= actor.attributes.移动步数;
  dy *= actor.attributes.移动步数;
  return slow ? { dx: Math.sign(dx), dy: Math.sign(dy) } : { dx, dy };
}

export function countActorIceSteps(actor, dx, dy, frozen, constrained, terrain, effects) {
  const cell = terrain.dungeon[actor.position.y]?.[actor.position.x];
  if (
    (cell?.环境 === terrain.environments.冰 || cell?.环境 === terrain.environments.血冰) &&
    !frozen &&
    !constrained &&
    (dx !== 0 || dy !== 0)
  ) {
    let distance = 0;
    let x = actor.position.x;
    let y = actor.position.y;
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    const maximum = cell?.环境 === terrain.environments.冰 ? 1 : 2;
    for (let i = 1; i <= maximum; i++) {
      const nextX = x + stepX;
      const nextY = y + stepY;
      if (
        effects.getCanMove(actor).call(void 0, x, y, nextX, nextY) &&
        (terrain.dungeon[nextY]?.[nextX]?.环境 === terrain.environments.冰 ||
          terrain.dungeon[nextY]?.[nextX]?.环境 === terrain.environments.血冰)
      ) {
        distance++;
        x = nextX;
        y = nextY;
      } else break;
    }
    return distance;
  }
}

// A long stride may end at the edge, but a diagonal may not turn into a slide along it.
export function limitStrideToBoard(x, y, dx, dy, steps, size) {
  if (dx) steps = Math.min(steps, dx > 0 ? size - 1 - x : x);
  if (dy) steps = Math.min(steps, dy > 0 ? size - 1 - y : y);
  return steps;
}

function prepareMovement(actor, dx, dy, remainingSteps, terrain, effects, maxSteps) {
  // The original unused energy read can invoke a getter; preserve it before status queries.
  const currentEnergy = actor.attributes.当前能量值 || 100;
  const stunned = actor.statuses.some((status) => status.类型 === '眩晕');
  const frozen = actor.statuses.some((status) => status.类型 === '冻结');
  const slow = actor.statuses.some((status) => status.类型 === '缓慢');
  const constrained = actor.statuses.some((status) => status.类型 === '牵制');
  if (stunned && (dx !== 0 || dy !== 0)) {
    ({ dx, dy } = disorientMovement(actor, dx, dy, slow, effects));
  } else if (slow) {
    dx = Math.sign(dx);
    dy = Math.sign(dy);
  }
  const iceSteps = countActorIceSteps(actor, dx, dy, frozen, constrained, terrain, effects);
  if (iceSteps !== undefined) remainingSteps = Number(remainingSteps) + iceSteps;
  if (maxSteps !== undefined) remainingSteps = Math.min(remainingSteps, maxSteps);
  dx = Math.sign(dx) * remainingSteps;
  dy = Math.sign(dy) * remainingSteps;
  const x = actor.position.x + dx;
  const y = actor.position.y + dy;
  if (x < 0 || x >= terrain.size || y < 0 || y >= terrain.size) {
    const origin = actor.position;
    remainingSteps = limitStrideToBoard(origin.x, origin.y, dx, dy, remainingSteps, terrain.size);
    if (remainingSteps < 1) return;
    dx = Math.sign(dx) * remainingSteps;
    dy = Math.sign(dy) * remainingSteps;
    return { dx, dy, x: origin.x + dx, y: origin.y + dy, remainingSteps, frozen, constrained };
  }
  return { dx, dy, x, y, remainingSteps, frozen, constrained };
}

/**
 * Ordered pipeline for an admitted movement. The world is shared, actor state is explicit, and
 * callbacks select their actor before evaluating legacy arguments. Local input,
 * editor mode, admission and network policy belong to the application adapter.
 */
export function moveActor(actor, dx, dy, remainingSteps, terrain, types, effects, lifecycle, maxSteps) {
  if (interactWithFence(actor, dx, dy, terrain, types, effects)) return;
  const movement = prepareMovement(actor, dx, dy, remainingSteps, terrain, effects, maxSteps);
  if (!movement) return;
  lifecycle.releaseCamera(actor);
  if (actor.isGrappling) {
    actor.isGrappling = false;
    lifecycle.cancelGrapple(actor);
  }
  if (!digMovementWall(actor, movement, terrain, effects)) return false;
  const travel = advanceMovement(actor, movement, terrain, types, effects);
  if (travel.missingCell) {
    lifecycle.renderMissingCell(actor);
    return;
  }
  lifecycle.settleMovement(actor, movement, travel);
  useMovementPortal(actor, terrain, types, effects, travel);
  if (travel.moved > 0 || movement.frozen) {
    lifecycle.recordDirection(actor, movement);
    activateMovementEquipment(actor, terrain, types, effects);
    lifecycle.finishRecordedMovement(actor, movement);
  }
  lifecycle.interruptAutoMove(actor, movement);
  dropMovementItem(actor, effects);
  lifecycle.redraw(actor);
}
