import { shuffleInPlace } from '../../core/shuffle.js';
function assertActor(actor, ports) {
  if (!actor || typeof ports?.assertActor !== 'function')
    throw new TypeError('Smoke bomb use requires an explicit actor');
  ports.assertActor(actor);
}

/** Preserve the smoke bomb's breadth-first placement and random direction order. */
export function useSmokeBomb(actor, item, ports) {
  assertActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;

  const range = item.自定义数据.get('扩散范围');
  const duration = item.自定义数据.get('持续时间');
  const origin = { x: actor.position.x, y: actor.position.y };
  const queue = [{ x: origin.x, y: origin.y, 距离: 0 }];
  const visited = new Set([`${origin.x},${origin.y}`]);
  let placedCount = 0;

  const placeSmoke = (x, y) => {
    if (ports.placement.isAvailable(actor, x, y, false)) {
      const smoke = ports.createSmoke(actor, {
        倒计时: duration,
        爆炸时间: duration,
      });
      if (ports.placement.placeItem(actor, smoke, x, y)) return true;
      ports.discardSmoke?.(actor, smoke);
    }
    return false;
  };

  if (placeSmoke(origin.x, origin.y)) placedCount++;

  for (let head = 0; head < queue.length && placedCount < range; head++) {
    const { x, y, 距离 } = queue[head];
    const directions = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    shuffleInPlace(directions, () => ports.random(actor));

    for (const [dx, dy] of directions) {
      const nextX = x + dx;
      const nextY = y + dy;
      const key = `${nextX},${nextY}`;
      if (
        nextX >= 0 &&
        nextX < ports.world.size(actor) &&
        nextY >= 0 &&
        nextY < ports.world.size(actor) &&
        !visited.has(key)
      ) {
        visited.add(key);
        if (placeSmoke(nextX, nextY)) {
          placedCount++;
          queue.push({ x: nextX, y: nextY, 距离: 距离 + 1 });
          if (placedCount >= range) break;
        }
      }
    }
    if (placedCount >= range) break;
  }

  if (!placedCount) {
    ports.notify(actor, '周围没有空间释放烟雾！', '错误');
    return false;
  }
  ports.notify(actor, '烟雾弥漫开来！', '成功');
  item.堆叠数量--;
  ports.commitPayment?.(actor, item);
  if (item.堆叠数量 <= 0) ports.destroyItem(actor, item.唯一标识, true);
  return true;
}
