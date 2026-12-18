const directions = [
  { dx: 1, dy: 0, currentWall: '右', targetWall: '左' },
  { dx: -1, dy: 0, currentWall: '左', targetWall: '右' },
  { dx: 0, dy: 1, currentWall: '下', targetWall: '上' },
  { dx: 0, dy: -1, currentWall: '上', targetWall: '下' },
];

/** The archmage searches outward from its selected target, unlike ordinary monster escape. */
export function chooseArchmageEscapeTarget(actor, monster, skillTarget, ports) {
  if (actor !== ports.actor) throw new TypeError('Archmage escape actor does not match ports');
  if (!skillTarget) return null;

  const maxDistance = monster.跟踪距离;
  const reachable = [];
  const queue = [{ x: skillTarget.position.x, y: skillTarget.position.y, distance: 0 }];
  const visited = new Set([`${monster.x},${monster.y}`]);
  const startsInRoom = ports.world.getRoomMap(actor)[monster.y][monster.x] !== -1;
  const startingRoom = ports.world.getRoomMap(actor)[monster.y][monster.x];

  while (queue.length > 0) {
    const current = queue.shift();
    const room = ports.world.getRoomMap(actor)[current.y][current.x];
    if (ports.world.getVisitedRooms(actor).has(room)) {
      if (!startsInRoom) {
        reachable.push({ x: current.x, y: current.y, distance: current.distance });
      } else if (room === startingRoom) {
        reachable.push({ x: current.x, y: current.y, distance: current.distance });
      }
    }

    if (current.distance > maxDistance) continue;

    for (const { dx, dy, currentWall, targetWall } of directions) {
      const x = current.x + dx;
      const y = current.y + dy;
      const key = `${x},${y}`;
      if (x < 0 || x >= ports.world.getDungeonSize(actor) || y < 0 || y >= ports.world.getDungeonSize(actor))
        continue;

      const source = ports.world.getDungeon(actor)[current.y][current.x];
      const destination = ports.world.getDungeon(actor)[y][x];
      const movement = ports.geometry.getMoveDirection(actor).call(void 0, current.x, current.y, x, y);
      if (source.isChallengeOneWay && movement !== source.oneWayAllowedDirection) continue;
      if (destination.isOneWay && movement !== destination.oneWayAllowedDirection) continue;
      if (source.墙壁[currentWall] || destination.墙壁[targetWall]) continue;
      if (
        [ports.data.getCellTypes(actor).墙壁, ports.data.getCellTypes(actor).上锁的门].includes(
          destination.背景类型,
        )
      )
        continue;

      if (!visited.has(key)) {
        const isPositionValid = ports.entities.getPositionValid(actor, monster);
        if (Reflect.apply(isPositionValid, monster, [x, y])) {
          visited.add(key);
          queue.push({ x, y, distance: current.distance + 1 });
        }
      }
    }
  }

  let farthest = null;
  let maxSelfDistance = -1;
  for (const point of reachable) {
    if (point.distance > maxSelfDistance) {
      maxSelfDistance = point.distance;
      farthest = { x: point.x, y: point.y, 距离: point.distance };
    }
  }
  return farthest;
}
