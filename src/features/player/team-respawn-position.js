const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const pointKey = ({ x, y }) => `${x},${y}`;

function inside(point, size) {
  return (
    Number.isSafeInteger(point?.x) &&
    Number.isSafeInteger(point?.y) &&
    point.x >= 0 &&
    point.y >= 0 &&
    point.x < size &&
    point.y < size
  );
}

function roomPoints(room, size) {
  if (
    !room ||
    ![room.x, room.y, room.w, room.h].every(Number.isSafeInteger) ||
    room.w < 1 ||
    room.h < 1 ||
    room.w > size ||
    room.h > size
  )
    return [];
  const points = [];
  for (let y = Math.max(0, room.y); y < Math.min(size, room.y + room.h); y++)
    for (let x = Math.max(0, room.x); x < Math.min(size, room.x + room.w); x++) points.push({ x, y });
  return points;
}

function* nearby(origin, size) {
  if (!inside(origin, size)) return;
  const seen = new Uint8Array(size * size),
    queue = new Uint32Array(size * size);
  queue[0] = origin.y * size + origin.x;
  seen[queue[0]] = 1;
  let length = 1;
  for (let head = 0; head < length; head++) {
    const index = queue[head],
      x = index % size,
      y = Math.floor(index / size);
    yield { x, y };
    for (const [dx, dy] of directions) {
      const nx = x + dx,
        ny = y + dy,
        next = ny * size + nx;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size || seen[next]) continue;
      seen[next] = 1;
      queue[length++] = next;
    }
  }
}

function candidatePolicy(actor, ports) {
  const { world, data } = ports,
    size = world.size,
    spawn = actor.spawnPosition;
  const fallback = inside(spawn, size) ? spawn : actor.position;
  if (data.randomCaveRespawn && (world.generator === 'cave' || world.generator === 'maze')) {
    const points = [],
      seen = new Set();
    const add = (point) => {
      if (!inside(point, size) || seen.has(pointKey(point))) return;
      seen.add(pointKey(point));
      points.push(point);
    };
    if (world.generator === 'cave') {
      for (const value of actor.revealedCells) {
        if (typeof value !== 'string') continue;
        const match = /^(\d+),(\d+)$/.exec(value);
        if (match) add({ x: Number(match[1]), y: Number(match[2]) });
      }
    } else {
      let budget = size * size * 2;
      for (const room of world.rooms) {
        if (room?.类型 !== '房间' || !actor.visitedRooms.has(room.id)) continue;
        for (const point of roomPoints(room, size)) {
          if (budget-- <= 0) break;
          add(point);
        }
        if (budget <= 0) break;
      }
    }
    return { preferred: actor.checkpoint ? spawn : null, points, fallback, randomized: true };
  }
  if (world.floor === 5) {
    const offset = Math.floor((size - 85) / 2),
      points = [];
    for (let y = Math.max(0, offset); y < Math.min(size, offset + 85); y++)
      for (let x = Math.max(0, offset); x < Math.min(size, offset + 85); x++)
        if (world.cells[y]?.[x]?.背景类型 === data.cellTypes.走廊) points.push({ x, y });
    return { preferred: null, points, fallback: null, randomized: true };
  }
  if (world.floor === 15) {
    const roomId = world.roomMap[actor.position.y]?.[actor.position.x];
    const room = world.rooms.find((entry) => entry?.id === roomId);
    const points = roomPoints(room, size);
    const final = room?.名称 === '最终秘室';
    return {
      preferred: null,
      points: final ? points.filter((point) => ports.canReachFinal?.(point.x, point.y) === true) : points,
      fallback: room ? { x: room.x + Math.floor(room.w / 2), y: room.y + Math.floor(room.h / 2) } : fallback,
      fallbackPoints: points,
      randomized: true,
    };
  }
  return { preferred: spawn, points: [], fallback, randomized: false };
}

// A crowded special room can leave a downed party with no way to free a tile.
// Only the known spawn and tiles actually mapped to its room are safe alternatives.
function* specialSpawnPoints(actor, world) {
  const spawn = actor.spawnPosition;
  if (!inside(spawn, world.size)) return;
  yield spawn;
  const id = world.roomMap[spawn.y]?.[spawn.x];
  if (!Number.isSafeInteger(id) || id < 0) return;
  const room = world.rooms.find((entry) => entry?.id === id);
  for (const point of roomPoints(room, world.size))
    if (world.roomMap[point.y]?.[point.x] === id) yield point;
}

/** A finite whole-team plan. With no random port this is a mutation-free feasibility preflight. */
export function planTeamRespawnPositions(actors, ports) {
  const size = ports?.world?.size;
  if (
    !Array.isArray(actors) ||
    actors.length < 1 ||
    actors.length > 64 ||
    new Set(actors).size !== actors.length ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 512 ||
    typeof ports.available !== 'function'
  )
    return null;
  const reserved = new Set(),
    result = new Map(),
    policies = new Map();
  const available = (actor, point) =>
    inside(point, size) &&
    !reserved.has(pointKey(point)) &&
    ports.available(actor, point.x, point.y) === true;
  const reserve = (actor, point) => {
    reserved.add(pointKey(point));
    result.set(actor, { x: point.x, y: point.y });
  };
  for (const actor of actors) {
    const { world, data } = ports;
    const explored = data.randomCaveRespawn && (world.generator === 'cave' || world.generator === 'maze');
    const preferred = explored
      ? actor.checkpoint
        ? actor.spawnPosition
        : null
      : world.floor !== 5 && world.floor !== 15
        ? actor.spawnPosition
        : null;
    if (preferred && available(actor, preferred)) reserve(actor, preferred);
    else policies.set(actor, candidatePolicy(actor, ports));
  }
  // Narrow room/corridor pools claim cells before broad nearest-spawn fallbacks.
  const ordered = actors
    .filter((actor) => !result.has(actor))
    .sort((left, right) => {
      const a = policies.get(left),
        b = policies.get(right);
      return (a.points.length || size * size) - (b.points.length || size * size);
    });
  for (const actor of ordered) {
    const policy = policies.get(actor),
      points = policy.points;
    let start = 0;
    if (policy.randomized && points.length && ports.random) {
      const random = ports.random();
      if (!Number.isFinite(random) || random < 0 || random >= 1) return null;
      start = Math.floor(random * points.length);
    }
    for (let offset = 0; offset < points.length; offset++) {
      const point = points[(start + offset) % points.length];
      if (available(actor, point)) {
        reserve(actor, point);
        break;
      }
    }
    if (result.has(actor)) continue;
    const special = ports.world.floor === 5 || ports.world.floor === 15;
    const fallbackPoints = policy.fallbackPoints ?? (special ? [] : nearby(policy.fallback, size));
    if (policy.fallback && available(actor, policy.fallback)) reserve(actor, policy.fallback);
    else
      for (const point of fallbackPoints)
        if (available(actor, point)) {
          reserve(actor, point);
          break;
        }
    if (!result.has(actor) && special)
      for (const point of specialSpawnPoints(actor, ports.world))
        if (available(actor, point)) {
          reserve(actor, point);
          break;
        }
    if (!result.has(actor)) return null;
  }
  return result;
}
