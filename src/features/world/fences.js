/** Shared dismantling rules for destructible fence terrain. */

// A swing costs a turn immediately. Only repeating work on this obstacle has a delay.
const lastSwing = new WeakMap();
export const FENCE_SWING_INTERVAL_MS = 200;

function invoke(callback, args) {
  return Reflect.apply(callback, undefined, args);
}

function requireActor(actor, ports) {
  if (!actor || typeof ports.assertActor !== 'function')
    throw new TypeError('Fence interaction requires an explicit actor');
  ports.assertActor(actor);
}

function cellAt(ports, x, y) {
  return ports.world.dungeon[y]?.[x];
}

/** Remove only the fence-owned cell association, then redraw the live world. */
export function removeFence(fence, ports) {
  if (fence.x !== null && fence.y !== null) {
    const cell = cellAt(ports, fence.x, fence.y);
    if (cell?.关联物品 === fence) {
      cell.关联物品 = null;
      if (cell.类型 === ports.data.cellTypes.item) cell.类型 = null;
    }
  }
  invoke(ports.effects.getRender(), []);
}

/** Apply the wall gate, progress counter and work interval for one actor. */
export function tryInteractFence(actor, fence, ports) {
  requireActor(actor, ports);

  const moveDirection = ports.pathfinding
    .getMoveDirection(actor)
    .call(void 0, actor.position.x, actor.position.y, fence.x, fence.y);
  const playerCell = cellAt(ports, actor.position.x, actor.position.y);
  const fenceCell = cellAt(ports, fence.x, fence.y);

  // Either the current cell's wall or the fence cell's reciprocal wall blocks work.
  if (moveDirection && playerCell && fenceCell) {
    if (playerCell.墙壁[moveDirection.当前墙] || fenceCell.墙壁[moveDirection.反方向墙]) {
      invoke(ports.effects.getNotify(actor), ['墙壁阻挡了操作！', '错误']);
      return false;
    }
  }

  const now = ports.now();
  let swings = lastSwing.get(fence);
  const previous = swings?.get(actor.attributes);
  if (previous !== undefined && now >= previous && now - previous < FENCE_SWING_INTERVAL_MS) return false;

  const current = fence.自定义数据.get('当前回合');
  const required = fence.自定义数据.get('所需回合');
  if (current < required) {
    if (!swings) lastSwing.set(fence, (swings = new WeakMap()));
    swings.set(actor.attributes, now);
    fence.自定义数据.set('当前回合', current + 1);
    invoke(ports.effects.getNotify(actor), [`正在破坏障碍... (${current + 1}/${required})`, '信息']);
    ports.turns.process(actor);
    return true;
  }

  removeFence(fence, ports);
  invoke(ports.effects.getNotify(actor), ['障碍已被清除！', '成功']);
  return true;
}
