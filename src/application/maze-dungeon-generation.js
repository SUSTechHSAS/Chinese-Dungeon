import {
  ensureMazeRoomsConnected,
  connectMazeRegions,
  placeMazeDoor,
  removeMazeDeadEnds,
} from '../features/world/maze-dungeon-connectivity.js';
import { fillMaze, growMazeTree } from '../features/world/maze-dungeon-layout.js';
import { generateMazeDungeon } from '../features/world/maze-dungeon-generation.js';
import { placeMazeRoomGroups } from '../features/world/maze-dungeon-rooms.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

const portsByRuntime = new WeakMap();

function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  }
  return selectors;
}

function liveWorldState(runtime, entries) {
  const world = {};
  for (const [name, field] of Object.entries(entries)) {
    Object.defineProperty(world, name, {
      enumerable: true,
      get: () => runtime.state.world[field],
      set: (value) => {
        runtime.state.world[field] = value;
      },
    });
  }
  return world;
}

function createPorts(runtime) {
  return {
    game: {
      get customSettings() {
        return runtime.state.game.自定义游戏设置;
      },
      get prng() {
        return runtime.state.game.prng;
      },
      get sokobanTasks() {
        return runtime.state.game.推箱子任务列表;
      },
      set sokobanTasks(value) {
        runtime.state.game.推箱子任务列表 = value;
      },
    },
    settings: liveSelectors(runtime, {
      initialDungeonSize: (current) => current.state.game.自定义游戏设置.地牢初始大小,
      initialRoomCount: (current) => current.state.game.自定义游戏设置.初始房间数量,
      pruneDeadEnds: (current) => current.state.game.自定义游戏设置.剔除死胡同,
    }),
    world: liveWorldState(runtime, {
      dungeonSize: '地牢大小',
      maxRooms: '最大房间数',
      currentFloor: '当前层数',
      dungeon: '地牢',
      roomMap: '房间地图',
      roomList: '房间列表',
      lockedRooms: '上锁房间列表',
      monsters: '所有怪物',
      timers: '所有计时器',
      visitedRooms: '已访问房间',
      doorInstances: '门实例列表',
    }),
    cellTypes: liveSelectors(runtime, {
      corridor: (current) => current.data.单元格类型.走廊,
      room: (current) => current.data.单元格类型.房间,
      wall: (current) => current.data.单元格类型.墙壁,
      door: (current) => current.data.单元格类型.门,
    }),
    types: liveSelectors(runtime, {
      cell: (current) => current.types.单元格,
      door: (current) => current.types.门,
    }),
    rooms: liveSelectors(runtime, {
      isRegionAvailable: (current) => current.rules.rooms.区域是否空闲,
    }),
    spawning: liveSelectors(runtime, {
      chooseWeighted: (current) => current.rules.spawning.加权随机选择,
    }),
    sokoban: liveSelectors(runtime, {
      generate: (current) => current.rules.sokoban.生成推箱子谜题,
    }),
    chess: liveSelectors(runtime, {
      generateBoard: (current) => current.rules.chess.生成解谜棋盘,
    }),
    generation: liveSelectors(runtime, {
      placeRoomGroups: (current) => current.rules.generation.放置房间群,
      fillMaze: (current) => current.rules.generation.填充迷宫,
      connectAllRegions: (current) => current.rules.generation.连接所有区域,
      removeDeadEnds: (current) => current.rules.generation.移除死胡同,
      finalizeDungeon: (current) => current.rules.generation.最终化地牢,
      growMazeTree: (current) => current.rules.generation.生长树算法,
      placeDoor: (current) => current.rules.generation._放置门,
      generateJarRoomContents: (current) => current.rules.generation.生成罐子房间内容,
      generatePlantRoomContents: (current) => current.rules.generation.生成植物房间内容,
      generateLibraryRoomContents: (current) => current.rules.generation.生成书库房间内容,
      generatePotionRoomContents: (current) => current.rules.generation.生成药水房内容,
    }),
    get console() {
      return runtime.platform.console;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Maze room generation requires this runtime local actor');
}

/** The native caller supplies the actor-bound room-group and finalization kernels. */
export function createWorldMazeDungeonGenerationPorts(runtime, actor) {
  if (
    runtime.players?.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    !isWorldActor(runtime, actor)
  )
    throw new TypeError('Native maze generation requires a current physical actor');
  return createPorts(runtime);
}

export function generateMazeDungeonWithRuntime(runtime, editorMode) {
  return generateMazeDungeon(getPorts(runtime), editorMode);
}

export function removeMazeDeadEndsWithRuntime(runtime) {
  return removeMazeDeadEnds(getPorts(runtime));
}

export function ensureMazeRoomsConnectedWithRuntime(runtime) {
  return ensureMazeRoomsConnected(getPorts(runtime));
}

export function placeMazeRoomGroupsWithActor(runtime, actor, startRegion, editorMode) {
  requireLocalActor(runtime, actor);
  return placeMazeRoomGroups(getPorts(runtime), actor, startRegion, editorMode);
}

export function placeMazeRoomGroupsForRuntime(runtime, startRegion, editorMode) {
  return placeMazeRoomGroupsWithActor(runtime, getLocalActor(runtime), startRegion, editorMode);
}

export function fillMazeWithRuntime(runtime, startRegion) {
  return fillMaze(getPorts(runtime), startRegion);
}

export function growMazeTreeWithRuntime(runtime, startX, startY, regionId) {
  return growMazeTree(getPorts(runtime), startX, startY, regionId);
}

export function connectMazeRegionsWithRuntime(runtime) {
  return connectMazeRegions(getPorts(runtime));
}

export function placeMazeDoorWithRuntime(runtime, x, y) {
  return placeMazeDoor(getPorts(runtime), x, y);
}
