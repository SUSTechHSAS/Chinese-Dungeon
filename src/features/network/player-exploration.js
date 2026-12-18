/** Recipient current-floor display history; native per-actor exploration stays on the host. */
export const PLAYER_EXPLORATION_CAPABILITY = 'player-exploration-v1';
const fields = ['version', 'actorId', 'floor', 'visitedRooms', 'revealedCells'];
const maxEntries = 512 * 512;
const counter = (value) => Number.isSafeInteger(value) && value >= 0;

function cellPoint(value) {
  if (typeof value !== 'string' || value.length > 33) return null;
  const match = /^(0|[1-9]\d*),(0|[1-9]\d*)$/.exec(value);
  if (!match) return null;
  const x = Number(match[1]),
    y = Number(match[2]);
  return counter(x) && counter(y) ? { x, y } : null;
}

function uniqueDataArray(value, check) {
  if (
    !Array.isArray(value) ||
    value.length > maxEntries ||
    Reflect.ownKeys(value).length !== value.length + 1
  )
    return false;
  const seen = new Set();
  for (let i = 0; i < value.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(i));
    if (
      !descriptor?.enumerable ||
      !Object.hasOwn(descriptor, 'value') ||
      !check(descriptor.value) ||
      seen.has(descriptor.value)
    )
      return false;
    seen.add(descriptor.value);
  }
  return true;
}

export function isPlayerExploration(value) {
  if (
    !value ||
    typeof value !== 'object' ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
    Reflect.ownKeys(value).length !== fields.length
  )
    return false;
  const record = {};
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!fields.includes(key) || !descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) return false;
    record[key] = descriptor.value;
  }
  return (
    record.version === 1 &&
    typeof record.actorId === 'string' &&
    record.actorId.length > 0 &&
    record.actorId.length <= 512 &&
    counter(record.floor) &&
    uniqueDataArray(record.visitedRooms, Number.isSafeInteger) &&
    uniqueDataArray(record.revealedCells, (key) => cellPoint(key) !== null)
  );
}

/** Detached, deterministic party visibility. Do not write this union into a native actor. */
export function collectTeamExploration(actors) {
  if (!Array.isArray(actors)) throw new TypeError('Team exploration requires native actor histories');
  const visitedRooms = new Set(),
    revealedCells = new Set();
  for (const actor of actors) {
    if (
      !(actor.visitedRooms instanceof Set) ||
      !(actor.revealedCells instanceof Set) ||
      actor.visitedRooms.size > maxEntries ||
      actor.revealedCells.size > maxEntries
    )
      throw new TypeError('Native team exploration is invalid');
    for (const id of actor.visitedRooms) {
      if (!Number.isSafeInteger(id)) throw new TypeError('Native team room exploration is invalid');
      visitedRooms.add(id);
    }
    for (const key of actor.revealedCells) {
      if (cellPoint(key) === null) throw new TypeError('Native team cave exploration is invalid');
      revealedCells.add(key);
    }
    if (visitedRooms.size > maxEntries || revealedCells.size > maxEntries)
      throw new TypeError('Native team exploration exceeds the current-floor bound');
  }
  return {
    visitedRooms: new Set([...visitedRooms].sort((a, b) => a - b)),
    revealedCells: new Set([...revealedCells].sort()),
  };
}

/** The default remains personal; hosts may supply a detached display-only party union. */
export function capturePlayerExploration(actor, floor, displayHistory = actor) {
  if (
    !(actor.visitedRooms instanceof Set) ||
    !(actor.revealedCells instanceof Set) ||
    !(displayHistory?.visitedRooms instanceof Set) ||
    !(displayHistory?.revealedCells instanceof Set)
  )
    throw new TypeError('Native exploration requires the selected actor history');
  const record = {
    version: 1,
    actorId: actor.id,
    floor,
    visitedRooms: [...displayHistory.visitedRooms],
    revealedCells: [...displayHistory.revealedCells],
  };
  if (!isPlayerExploration(record)) throw new TypeError('Native player exploration is invalid');
  return record;
}

/** Validate on the detached floor before committing visibility or any other live state. */
export function validatePlayerExploration(value, world, actorId = undefined) {
  if (!isPlayerExploration(value)) throw new TypeError('Invalid private player exploration');
  if (value.floor !== world.当前层数 || (actorId !== undefined && value.actorId !== actorId))
    throw new TypeError('Player exploration belongs to another actor or floor');
  const roomIds = new Set(world.房间列表.map((room) => Number(room.id)));
  // Original cave/Minotaur generators mark the outside-room region as visited.
  // It is a floor-map sentinel, not a reference to a missing room record.
  roomIds.add(-1);
  if (value.visitedRooms.some((id) => !roomIds.has(id)))
    throw new TypeError('Player exploration references an unknown room');
  for (const key of value.revealedCells) {
    const { x, y } = cellPoint(key);
    if (x >= world.地牢大小 || y >= world.地牢大小 || !world.地牢[y]?.[x])
      throw new TypeError('Player exploration references a cell outside the floor');
  }
}

function flagDescriptor(cell) {
  for (let target = cell; target; target = Object.getPrototypeOf(target)) {
    const descriptor = Object.getOwnPropertyDescriptor(target, '已揭示');
    if (descriptor) {
      if (!Object.hasOwn(descriptor, 'value'))
        throw new TypeError('Network exploration cannot use a cell accessor');
      return descriptor;
    }
  }
  return null;
}

/** Prepare small view writes without mutating COW-shared cells or scanning every delta grid. */
export function preparePlayerExplorationCellFlags(
  dungeon,
  previous,
  next,
  { full = false, dirtyCells = [] } = {},
) {
  const writes = new Map();
  const queue = (x, y, revealed) => {
    const cell = dungeon[y]?.[x];
    if (!cell) throw new TypeError('Network exploration references a missing cell');
    if (flagDescriptor(cell)?.value !== revealed) writes.set(cell, revealed);
  };
  if (full) {
    for (let y = 0; y < dungeon.length; y++)
      for (let x = 0; x < dungeon[y].length; x++) queue(x, y, next.has(`${x},${y}`));
  } else {
    if (previous !== next) {
      for (const key of previous) {
        if (next.has(key)) continue;
        const { x, y } = cellPoint(key);
        queue(x, y, false);
      }
      for (const key of next) {
        if (previous.has(key)) continue;
        const { x, y } = cellPoint(key);
        queue(x, y, true);
      }
    }
    // A dirty cell was decoded from the public floor and does not carry private visibility.
    for (const { x, y } of dirtyCells) queue(x, y, next.has(`${x},${y}`));
  }
  const assertWritable = () => {
    for (const cell of writes.keys()) {
      if (
        flagDescriptor(cell)?.writable === false ||
        (!Object.hasOwn(cell, '已揭示') && !Object.isExtensible(cell))
      )
        throw new TypeError('Network exploration cannot replace a cell flag');
    }
  };
  assertWritable();
  return {
    assertWritable,
    commit() {
      assertWritable();
      for (const [cell, revealed] of writes) cell.已揭示 = revealed;
    },
  };
}
