import { isWorldActor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { guardedPorts } from './world-dungeon-generation.js';
import { createWorldMazeLevelPorts } from './maze-levels.js';
import { createWorldWizardLibraryPorts } from './wizard-library.js';
import { createWorldFinalBossPorts } from './final-boss.js';
import { createWorldSunkenMazePorts } from './sunken-maze.js';
import { armWorldSpecialFloorObjectives } from './world-special-floor-objectives.js';
import { registerGeneratedWorldBoss } from './world-boss-exits.js';
import { SPECIAL_FLOOR_MINIMUM_SIZE } from '../world/floor-definitions.js';
import { generateMazeLevel } from '../features/world/maze-generation.js';
import { generateMazeMonsters } from '../features/world/maze-population.js';
import { checkMazeRoomConnectivity } from '../features/world/maze-connectivity.js';
import { generateWizardLibrary } from '../features/world/wizard-library-generation.js';
import { generateWizardRuneCircleGroup } from '../features/world/wizard-library-population.js';
import { generateFinalBossLevel } from '../features/world/final-boss-generation.js';
import { generateSunkenMaze } from '../features/world/sunken-maze-generation.js';

const active = new WeakSet();
const noop = () => undefined;
const refuse = () => false;
const fail = (code) => Object.assign(new TypeError('Native special floor: ' + code), { code });
const names = new Map([
  ['生成迷宫关卡', 5],
  ['生成法师图书馆', 10],
  ['生成最终首领楼层', 15],
  ['生成沉没的迷宫', null],
]);
const roots = [
  'attributes',
  'position',
  'spawnPosition',
  'inventory',
  'equipment',
  'initialAttributes',
  'permanentBuffs',
  'visitedRooms',
  'revealedCells',
];
const point = (v, size) =>
  Number.isSafeInteger(v?.x) &&
  Number.isSafeInteger(v?.y) &&
  v.x >= 0 &&
  v.y >= 0 &&
  v.x < size &&
  v.y < size;
function native(runtime) {
  return (
    !!runtime &&
    !runtime.disposed &&
    runtime.players?.localIsObserver === true &&
    !!runtime.nativeHost &&
    !runtime.nativeHost.closed &&
    !runtime.state.network?.联机模式
  );
}
function worldLease(runtime) {
  const state = runtime.state,
    world = state.world,
    game = state.game,
    host = runtime.nativeHost,
    directory = runtime.players,
    types = runtime.types,
    rules = runtime.rules,
    data = runtime.data,
    platform = runtime.platform,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    random = game.prng,
    size = world.地牢大小;
  return () =>
    native(runtime) &&
    runtime.state === state &&
    state.world === world &&
    state.game === game &&
    runtime.nativeHost === host &&
    runtime.players === directory &&
    runtime.types === types &&
    runtime.rules === rules &&
    runtime.data === data &&
    runtime.platform === platform &&
    world.当前层数 === floor &&
    world.地牢大小 === size &&
    getWorldFloorEpoch(runtime) === epoch &&
    game.prng === random;
}
function replace(source, values) {
  const descriptors = Object.getOwnPropertyDescriptors(source);
  for (const [key, value] of Object.entries(values)) descriptors[key] = { value, enumerable: true };
  return Object.defineProperties({}, descriptors);
}
function notify(runtime, actor, content, type = '信息') {
  runtime.events?.emit?.('actor:notification', { id: actor.id, content, type });
}

/** A valid small ordinary floor can enter the fixed-size named layout. */
export function canGenerateWorldSpecialFloor(runtime, actor, name, floor = runtime?.state?.world?.当前层数) {
  if (!native(runtime) || !isWorldActor(runtime, actor) || !names.has(name)) return false;
  const world = runtime.state.world,
    required = names.get(name),
    size = world.地牢大小;
  return (
    Number.isSafeInteger(floor) &&
    (required === null ? floor > 15 : floor === required) &&
    Number.isSafeInteger(size) &&
    size > 0 &&
    size <= 512 &&
    typeof runtime.state.game.prng === 'function' &&
    typeof runtime.types.单元格 === 'function'
  );
}

/** Synchronous real-body generation, with separate persistent objective leases after completion. */
export function generateWorldSpecialFloor(runtime, actor, name, { current } = {}) {
  if (
    active.has(runtime) ||
    typeof current !== 'function' ||
    !canGenerateWorldSpecialFloor(runtime, actor, name)
  )
    throw fail('UNSUPPORTED_GENERATION');
  if (runtime.state.world.地牢大小 < SPECIAL_FLOOR_MINIMUM_SIZE)
    runtime.state.world.地牢大小 = SPECIAL_FLOOR_MINIMUM_SIZE;
  const liveWorld = worldLease(runtime),
    references = roots.map((key) => [key, actor[key]]),
    requireCurrent = () => {
      if (
        !active.has(runtime) ||
        !liveWorld() ||
        !isWorldActor(runtime, actor) ||
        references.some(([key, value]) => actor[key] !== value)
      )
        throw fail('STALE_GENERATION');
    },
    requireCallback = () => {
      requireCurrent();
      if (current() !== true) throw fail('STALE_GENERATION');
      requireCurrent();
    };
  active.add(runtime);
  try {
    requireCallback();
    if (name === '生成迷宫关卡') {
      const raw = createWorldMazeLevelPorts(runtime, actor);
      const place = raw.placement.placeMonsterInCell;
      let bossPlaced = false;
      raw.placement = replace(raw.placement, {
        placeMonsterInCell: (monster, x, y) => {
          const placed = Reflect.apply(place, undefined, [monster, x, y]);
          if (placed === true && Object.getPrototypeOf(monster) === runtime.types.米诺陶.prototype) {
            registerGeneratedWorldBoss(runtime, runtime.nativeHost, 'maze', monster);
            bossPlaced = true;
          }
          return placed;
        },
      });
      let ports;
      raw.specialLevels = replace(raw.specialLevels, {
        generateMonsters: (selected, quantity) => {
          if (selected !== actor) throw fail('FOREIGN_GENERATION_ACTOR');
          return generateMazeMonsters(actor, ports, quantity);
        },
      });
      raw.camera = { updateViewport: noop };
      raw.canvas = { updateInterface: noop };
      raw.renderer = { draw: noop };
      ports = guardedPorts(raw, requireCurrent, requireCallback);
      generateMazeLevel(actor, ports);
      requireCallback();
      if (!bossPlaced) throw fail('BOSS_NOT_PLACED');
    } else if (name === '生成法师图书馆') {
      const raw = createWorldWizardLibraryPorts(runtime, actor);
      const place = raw.placement.placeMonsterInRoom;
      let bossPlaced = false;
      raw.placement = replace(raw.placement, {
        placeMonsterInRoom: (monster, room, ...args) => {
          const placed = Reflect.apply(place, undefined, [monster, room, ...args]);
          if (
            placed === true &&
            Object.getPrototypeOf(monster) === runtime.types.大魔法师.prototype &&
            room === runtime.state.world.房间列表.find((entry) => entry.名称 === '最终秘室')
          ) {
            registerGeneratedWorldBoss(runtime, runtime.nativeHost, 'archmage', monster);
            bossPlaced = true;
          }
          return placed;
        },
      });
      let ports;
      raw.specialLevels = replace(raw.specialLevels, {
        checkRoomConnectivity: (room) => checkMazeRoomConnectivity(ports, room),
        generateRuneCircles: (room, quantity) => generateWizardRuneCircleGroup(ports, room, quantity),
        generateFinalPortal: refuse,
      });
      raw.notifications = { show: (content, type) => notify(runtime, actor, content, type) };
      raw.camera = { updateViewport: noop };
      raw.canvas = { updateInterface: noop };
      raw.renderer = { draw: noop };
      ports = guardedPorts(raw, requireCurrent, requireCallback);
      generateWizardLibrary(ports, actor);
      requireCallback();
      if (!bossPlaced) throw fail('BOSS_NOT_PLACED');
      if (armWorldSpecialFloorObjectives(runtime, runtime.nativeHost, { kind: 'library' }) === false)
        throw fail('OBJECTIVES_NOT_ARMED');
    } else if (name === '生成最终首领楼层') {
      const raw = createWorldFinalBossPorts(runtime, actor),
        guards = [];
      raw.attachGuardDeathPortal = (guard) => {
        guards.push(guard);
      };
      raw.specialLevels = replace(raw.specialLevels, { generateFinalPortal: refuse });
      raw.notifications = { show: (content, type) => notify(runtime, actor, content, type) };
      raw.camera = { updateViewport: noop };
      raw.renderer = { draw: noop };
      generateFinalBossLevel(guardedPorts(raw, requireCurrent, requireCallback), actor);
      requireCallback();
      if (armWorldSpecialFloorObjectives(runtime, runtime.nativeHost, { kind: 'final', guards }) === false)
        throw fail('OBJECTIVES_NOT_ARMED');
    } else {
      const raw = createWorldSunkenMazePorts(runtime, actor);
      Object.defineProperties(raw, {
        updateViewport: { enumerable: true, value: noop },
        updateInterface: { enumerable: true, value: noop },
      });
      generateSunkenMaze(guardedPorts(raw, requireCurrent, requireCallback));
      const world = runtime.state.world,
        room = world.房间地图[actor.spawnPosition.y]?.[actor.spawnPosition.x];
      if (world.已访问房间.has(room)) actor.visitedRooms.add(room);
    }
    requireCallback();
    const world = runtime.state.world,
      size = world.地牢大小;
    if (
      !Array.isArray(world.地牢) ||
      world.地牢.length !== size ||
      !world.地牢.every(
        (row) =>
          Array.isArray(row) &&
          row.length === size &&
          row.every((cell) => cell instanceof runtime.types.单元格),
      ) ||
      !point(actor.spawnPosition, size)
    )
      throw fail('INCOMPLETE_GENERATION');
    return true;
  } finally {
    active.delete(runtime);
  }
}

/** Retain original candidate/RNG rules, excluding the vicinity of every living native body. */
export function generateWorldMazeMonsters(runtime, actor, quantity) {
  if (
    !native(runtime) ||
    !isWorldActor(runtime, actor) ||
    actor.attributes.当前生命值 <= 0 ||
    runtime.state.world.当前层数 !== 5 ||
    !Number.isSafeInteger(quantity) ||
    quantity < 0 ||
    quantity > 256
  )
    return false;
  const live = worldLease(runtime),
    dungeon = runtime.state.world.地牢,
    attributes = actor.attributes,
    requireCurrent = () => {
      if (
        !live() ||
        runtime.state.world.地牢 !== dungeon ||
        !isWorldActor(runtime, actor) ||
        actor.attributes !== attributes ||
        actor.attributes.当前生命值 <= 0
      )
        throw fail('STALE_MAZE_POPULATION');
    },
    raw = createWorldMazeLevelPorts(runtime, actor),
    place = raw.placement.placeMonsterInCell;
  raw.placement = replace(raw.placement, {
    placeMonsterInCell: (monster, x, y) => {
      requireCurrent();
      if (
        runtime.players
          .list()
          .some(
            (body) =>
              isWorldActor(runtime, body) &&
              body.attributes.当前生命值 > 0 &&
              Math.abs(x - body.position.x) + Math.abs(y - body.position.y) <= 15,
          )
      )
        return false;
      return Reflect.apply(place, undefined, [monster, x, y]);
    },
  });
  requireCurrent();
  generateMazeMonsters(actor, guardedPorts(raw, requireCurrent), quantity);
  requireCurrent();
  return true;
}
