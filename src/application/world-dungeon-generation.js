import { isWorldActor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { createWorldStandardDungeonGenerationPorts } from './standard-dungeon-generation.js';
import { createWorldCaveGenerationPorts } from './cave-generation.js';
import { createWorldMazeDungeonGenerationPorts } from './maze-dungeon-generation.js';
import { createWorldMazeDungeonFinalizationPorts } from './maze-dungeon-finalization.js';
import { createWorldSokobanGenerationPorts } from './sokoban-workflow.js';
import { createWorldSpecialRoomGenerationPorts } from './special-room-generation.js';
import { generateStandardDungeon } from '../features/world/standard-dungeon-generation.js';
import { generateCaveDungeon } from '../features/world/cave-generation.js';
import {
  initializeCaveMap,
  iterateCaveCellularAutomaton,
  processCaveConnectivity,
  findCaveRegions,
  connectCaves,
} from '../features/world/cave-layout.js';
import {
  generateCaveScoreMap,
  placeCaveEntrances,
  placeCaveScoredContent,
} from '../features/world/cave-placement.js';
import { createCaveStair, generateCaveBarricades } from '../features/world/cave-structures.js';
import { generateCaveRecipeScrolls } from '../features/world/cave-population.js';
import { generateMazeDungeon } from '../features/world/maze-dungeon-generation.js';
import { placeMazeRoomGroups } from '../features/world/maze-dungeon-rooms.js';
import { fillMaze, growMazeTree } from '../features/world/maze-dungeon-layout.js';
import {
  connectMazeRegions,
  ensureMazeRoomsConnected,
  placeMazeDoor,
  removeMazeDeadEnds,
} from '../features/world/maze-dungeon-connectivity.js';
import { finalizeMazeDungeon } from '../features/world/maze-dungeon-finalization.js';
import { calculateMazeDistanceMap } from '../features/world/maze-dungeon-distance-map.js';
import { generateMazeRoomTraps } from '../features/world/maze-dungeon-traps.js';
import { findMazeDungeonPlacement } from '../features/world/maze-dungeon-placement.js';
import { generateSokobanPuzzle } from '../features/world/sokoban-workflow.js';
import { generateSpecialRooms } from '../features/world/special-room-generation.js';

const generators = new Set(['default', 'cave', 'maze']);
const activeJobs = new WeakMap();
const noop = () => undefined;
const fail = (code) => Object.assign(new TypeError('Native dungeon generation: ' + code), { code });
const nativeActor = (runtime, actor) =>
  !!runtime &&
  !runtime.disposed &&
  runtime.players?.localIsObserver === true &&
  !!runtime.nativeHost &&
  !runtime.nativeHost.closed &&
  !runtime.state.network?.联机模式 &&
  isWorldActor(runtime, actor);

/** Host disposal settles native solver promises before its FIFO is drained. */
export function cancelWorldDungeonGeneration(runtime, host) {
  const jobs = activeJobs.get(runtime);
  if (!jobs) return false;
  let cancelled = false;
  for (const job of [...jobs])
    if (job.host === host) {
      job.cancel();
      cancelled = true;
    }
  return cancelled;
}

/** A configuration edit applies to a new floor without relabeling cached/live terrain. */
export function getWorldDungeonGenerationMode(runtime) {
  const configured = runtime.state.game.联机开局配置?.generator;
  return generators.has(configured) ? configured : runtime.state.world.地牢生成方式;
}

/** Pure admission for the original three normal generators, not a trial generation or fallback. */
export function canGenerateWorldDungeon(
  runtime,
  actor,
  floor = runtime?.state?.world?.当前层数,
  mode = runtime?.state?.world?.地牢生成方式,
) {
  try {
    if (!nativeActor(runtime, actor) || !Number.isSafeInteger(floor) || floor < 0) return false;
    const settings = runtime.state.game.自定义游戏设置,
      initialSize = settings?.地牢初始大小,
      roomCount = settings?.初始房间数量,
      size = initialSize + floor * 2;
    return (
      generators.has(mode) &&
      Number.isSafeInteger(initialSize) &&
      initialSize >= 16 &&
      Number.isSafeInteger(size) &&
      size <= 512 &&
      Number.isSafeInteger(roomCount) &&
      roomCount >= 2 &&
      (roomCount <= 256 || (mode === 'maze' && roomCount === 999)) &&
      Array.isArray(runtime.data.房间尺寸范围) &&
      runtime.data.房间尺寸范围.length === 2 &&
      runtime.data.房间尺寸范围.every((value) => Number.isSafeInteger(value) && value >= 2) &&
      runtime.data.房间尺寸范围[0] <= runtime.data.房间尺寸范围[1] &&
      runtime.data.房间尺寸范围[1] + 10 < size &&
      typeof runtime.state.game.prng === 'function' &&
      typeof runtime.types.单元格 === 'function' &&
      (mode !== 'cave' ||
        (Number.isFinite(settings.洞穴开阔度) && settings.洞穴开阔度 >= 0 && settings.洞穴开阔度 <= 100))
    );
  } catch {
    return false;
  }
}

function replaceSelectors(source, overrides) {
  const descriptors = Object.getOwnPropertyDescriptors(source);
  for (const [key, value] of Object.entries(overrides))
    descriptors[key] = { value, enumerable: true, configurable: false, writable: false };
  return Object.defineProperties({}, descriptors);
}

/** Preserve live getter timing and function metadata, including fillMaze.length used by connectivity. */
export function guardedPorts(source, requireCurrent, requireCallback = requireCurrent) {
  const boxes = new WeakMap(),
    functions = new WeakMap(),
    receivers = new WeakMap();
  const plain = (value) =>
    value !== null &&
    typeof value === 'object' &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
  const guardedFunction = (value) => {
    let wrapped = functions.get(value);
    if (!wrapped) {
      wrapped = new Proxy(value, {
        apply(target, receiver, args) {
          requireCallback();
          const result = Reflect.apply(target, receivers.get(receiver) ?? receiver, args);
          requireCallback();
          return typeof result === 'function' ? guardedFunction(result) : result;
        },
      });
      functions.set(value, wrapped);
    }
    return wrapped;
  };
  const box = (value, callable = true) => {
    const cached = boxes.get(value)?.get(callable);
    if (cached) return cached;
    const target = {};
    if (!boxes.has(value)) boxes.set(value, new Map());
    boxes.get(value).set(callable, target);
    receivers.set(target, value);
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
      Object.defineProperty(target, key, {
        enumerable: descriptor.enumerable,
        get() {
          requireCurrent();
          const selected = Reflect.get(value, key, value);
          if (key === 'actor' || key === 'console' || key === 'nativeGeneration') return selected;
          const invoke = callable && !['types', 'constructors', 'cellTypes', 'data'].includes(key);
          if (typeof selected === 'function') return invoke ? guardedFunction(selected) : selected;
          return plain(selected) ? box(selected, invoke) : selected;
        },
        ...(descriptor.set || descriptor.writable
          ? {
              set(selected) {
                requireCurrent();
                if (!Reflect.set(value, key, selected, value)) throw fail('READONLY_PORT');
                requireCurrent();
              },
            }
          : {}),
      });
    }
    return target;
  };
  return box(source);
}

/** Same-runtime, same-body generation. It never selects or writes the observer's player state. */
export async function generateWorldDungeon(runtime, actor, { current } = {}) {
  if (typeof current !== 'function' || !canGenerateWorldDungeon(runtime, actor))
    throw fail('WORLD_GENERATION_UNSUPPORTED');
  const state = runtime.state,
    world = state.world,
    game = state.game,
    directory = runtime.players,
    types = runtime.types,
    rules = runtime.rules,
    data = runtime.data,
    platform = runtime.platform,
    host = runtime.nativeHost,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    roots = [
      'attributes',
      'position',
      'spawnPosition',
      'inventory',
      'equipment',
      'initialAttributes',
      'permanentBuffs',
    ].map((key) => [key, actor[key]]),
    cancellation = new Set();
  let active = true,
    random = game.prng,
    mode = world.地牢生成方式,
    fallbackUsed = false,
    cancelled = false;
  const requireCurrent = () => {
    if (
      !active ||
      cancelled ||
      !nativeActor(runtime, actor) ||
      runtime.state !== state ||
      state.world !== world ||
      state.game !== game ||
      runtime.players !== directory ||
      runtime.types !== types ||
      runtime.rules !== rules ||
      runtime.data !== data ||
      runtime.platform !== platform ||
      runtime.nativeHost !== host ||
      world.当前层数 !== floor ||
      getWorldFloorEpoch(runtime) !== epoch ||
      world.地牢生成方式 !== mode ||
      game.prng !== random ||
      !roots.every(([key, value]) => actor[key] === value)
    )
      throw fail('WORLD_GENERATION_STALE');
  };
  // Pure hot-path selectors use the constant-time native lease. Potential callbacks
  // and async boundaries also recheck the whole host cohort through its authority.
  const requireCallback = () => {
    requireCurrent();
    if (current() !== true) throw fail('WORLD_GENERATION_STALE');
    requireCurrent();
  };
  const job = {
    host,
    cancel() {
      if (cancelled) return;
      cancelled = true;
      const callbacks = [...cancellation];
      cancellation.clear();
      for (const callback of callbacks) {
        try {
          callback();
        } catch {}
      }
    },
  };
  requireCurrent();
  const standard = createWorldStandardDungeonGenerationPorts(runtime, actor),
    cave = createWorldCaveGenerationPorts(runtime, actor),
    maze = createWorldMazeDungeonGenerationPorts(runtime, actor),
    finalization = createWorldMazeDungeonFinalizationPorts(runtime, actor),
    special = createWorldSpecialRoomGenerationPorts(runtime, actor);
  let standardPorts, cavePorts, mazePorts, finalizationPorts, specialPorts;
  const notify = (content, type = '信息') => {
    requireCurrent();
    runtime.events?.emit?.('actor:notification', { id: actor.id, content, type });
    requireCurrent();
  };
  const findPlacement = (x, y) => {
    requireCurrent();
    return findMazeDungeonPlacement(
      {
        world: { dungeonSize: world.地牢大小, roomMap: world.房间地图, visitedRooms: actor.visitedRooms },
        placement: {
          isAvailable: (px, py) => {
            requireCurrent();
            return runtime.rules.placement.位置是否可用.call(undefined, px, py, false);
          },
        },
      },
      x,
      y,
    );
  };
  const recoverCave = async () => {
    requireCallback();
    if (fallbackUsed) throw fail('CAVE_RECOVERY_EXHAUSTED');
    fallbackUsed = true;
    notify('未能生成有效的洞穴区域，将在同一原生房间使用默认生成器；不会重置玩家或连接。', '错误');
    // The original fallback resets the entire local game. Native fallback is one bounded
    // fresh-floor attempt, with the current seed and no second actor/energy/death reset.
    mode = 'default';
    world.地牢生成方式 = mode;
    runtime.rules.random.初始化随机数生成器.call(undefined, game.当前游戏种子);
    random = game.prng;
    requireCurrent();
    await generateStandardDungeon(standardPorts, false);
    requireCurrent();
  };
  const generateNativeSokoban = (room, editorMode) => {
    requireCallback();
    const dungeon = world.地牢,
      rooms = world.房间列表,
      requirePuzzle = () => {
        requireCallback();
        if (world.地牢 !== dungeon || world.房间列表 !== rooms || !rooms.includes(room))
          throw fail('WORLD_GENERATION_STALE');
      },
      sokoban = createWorldSokobanGenerationPorts(runtime, actor);
    sokoban.notifications = { addLog: notify, show: notify };
    sokoban.renderer = { draw: noop };
    sokoban.nativeGeneration = Object.freeze({
      maxAttempts: 150,
      current() {
        try {
          requirePuzzle();
          return true;
        } catch {
          return false;
        }
      },
      subscribe(callback) {
        if (typeof callback !== 'function') throw fail('INVALID_GENERATION_CANCELLATION');
        if (cancelled || !active) {
          callback();
          return noop;
        }
        cancellation.add(callback);
        return () => cancellation.delete(callback);
      },
    });
    const puzzlePorts = guardedPorts(sokoban, requirePuzzle),
      task = generateSokobanPuzzle(puzzlePorts, room, editorMode);
    // Observe exceptional early parent failure without changing the promise subsequently
    // awaited by the original Promise.all or replacing its failure with success.
    task.catch(noop);
    return task;
  };
  cave.caveRules = replaceSelectors(cave.caveRules, {
    initializeMap: (chance) => initializeCaveMap(cavePorts, chance),
    iterateCellularAutomaton: () => iterateCaveCellularAutomaton(cavePorts),
    processConnectivity: () => processCaveConnectivity(cavePorts),
    findRegions: (type) => findCaveRegions(cavePorts, type),
    connectCaves: (left, right) => connectCaves(cavePorts, left, right),
    generateScoreMap: (criteria, options) => generateCaveScoreMap(cavePorts, criteria, options),
    placeEntrances: (scores, area) => placeCaveEntrances(cavePorts, scores, area),
    createStair: (type) => {
      const stair = createCaveStair(cavePorts, type);
      // Shared stairs cannot capture a generating leader as gameplay authority.
      // Actual standing actors nominate stairs through requestWorldTeamStairs.
      stair.使用 = () => false;
      return stair;
    },
    generateBarricades: () => generateCaveBarricades(cavePorts),
    placeScoredContent: (scores, area, type) => placeCaveScoredContent(cavePorts, scores, area, type),
    generateRecipeScrolls: (area, selectedFloor) => generateCaveRecipeScrolls(cavePorts, area, selectedFloor),
  });
  cave.effects = replaceSelectors(cave.effects, {
    resetGame: () => () => {
      throw fail('NATIVE_GLOBAL_RESET_FORBIDDEN');
    },
    switchFloor: () => () => false,
    generateDungeon: () => () => {
      throw fail('NATIVE_RECURSIVE_GENERATION_FORBIDDEN');
    },
    recoverInvalidCave: recoverCave,
    notify: () => notify,
    findPlacement: () => findPlacement,
    updateViewport: () => noop,
    updateInterface: () => noop,
  });
  standard.caves = replaceSelectors(standard.caves, {
    generateDungeon: () => generateCaveDungeon(cavePorts),
    generateBarricades: () => generateCaveBarricades(cavePorts),
  });
  standard.generation = replaceSelectors(standard.generation, {
    generateMazeDungeon: (editorMode) => generateMazeDungeon(mazePorts, editorMode),
  });
  special.sokoban = { generatePuzzle: generateNativeSokoban };
  special.notifications = { show: notify, addLog: notify };
  special.renderer = { draw: noop };
  standard.rooms = replaceSelectors(standard.rooms, {
    generateSpecialRooms: (editorMode) => {
      const task = generateSpecialRooms(specialPorts, editorMode);
      task.catch(noop);
      // The legacy wrapper is async even when it has no awaited inner work. Keep
      // its own failure inside the same native generation completion barrier.
      game.推箱子任务列表.push(task);
      return task;
    },
  });
  standard.camera = { updateViewport: noop };
  standard.canvas = { updateInterface: noop };
  standard.loading = { showWaiting: noop, hideWaiting: noop };
  maze.generation = replaceSelectors(maze.generation, {
    placeRoomGroups: (start, editorMode) => placeMazeRoomGroups(mazePorts, actor, start, editorMode),
    fillMaze: (start) => fillMaze(mazePorts, start),
    connectAllRegions: () => connectMazeRegions(mazePorts),
    removeDeadEnds: () => removeMazeDeadEnds(mazePorts),
    finalizeDungeon: (editorMode) => finalizeMazeDungeon(finalizationPorts, actor, editorMode),
    growMazeTree: (x, y, region) => growMazeTree(mazePorts, x, y, region),
    placeDoor: (x, y) => placeMazeDoor(mazePorts, x, y),
  });
  maze.sokoban = { generate: generateNativeSokoban };
  finalization.generation = replaceSelectors(finalization.generation, {
    ensureRoomsConnected: () => ensureMazeRoomsConnected(mazePorts),
    calculateDistanceMap: (x, y) => calculateMazeDistanceMap(finalizationPorts, x, y),
    generateTraps: (room) => generateMazeRoomTraps(finalizationPorts, room),
  });
  finalization.caves = replaceSelectors(finalization.caves, {
    generateBarricades: () => generateCaveBarricades(cavePorts),
  });
  finalization.camera = { updateViewport: noop };
  finalization.canvas = { updateInterface: noop };
  finalization.minimap = { draw: noop };
  finalization.loading = { showWaiting: noop, hideWaiting: noop };
  standardPorts = guardedPorts(standard, requireCurrent, requireCallback);
  cavePorts = guardedPorts(cave, requireCurrent, requireCallback);
  mazePorts = guardedPorts(maze, requireCurrent, requireCallback);
  finalizationPorts = guardedPorts(finalization, requireCurrent, requireCallback);
  specialPorts = guardedPorts(special, requireCurrent, requireCallback);
  if (!activeJobs.has(runtime)) activeJobs.set(runtime, new Set());
  const jobs = activeJobs.get(runtime);
  jobs.add(job);
  try {
    requireCallback();
    await generateStandardDungeon(standardPorts, false);
    requireCallback();
    const size = world.地牢大小;
    if (
      !Number.isSafeInteger(size) ||
      size < 1 ||
      size > 512 ||
      !Array.isArray(world.地牢) ||
      world.地牢.length !== size ||
      !world.地牢.every(
        (row) =>
          Array.isArray(row) && row.length === size && row.every((cell) => cell instanceof types.单元格),
      ) ||
      !Number.isSafeInteger(actor.spawnPosition.x) ||
      !Number.isSafeInteger(actor.spawnPosition.y) ||
      actor.spawnPosition.x < 0 ||
      actor.spawnPosition.y < 0 ||
      actor.spawnPosition.x >= size ||
      actor.spawnPosition.y >= size
    )
      throw fail('WORLD_GENERATION_INCOMPLETE');
    return true;
  } finally {
    job.cancel();
    active = false;
    jobs.delete(job);
    if (jobs.size === 0) activeJobs.delete(runtime);
  }
}
