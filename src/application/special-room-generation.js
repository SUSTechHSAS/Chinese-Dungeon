import {
  connectSpecialRoom,
  generateSpecialRooms,
  generateTreasureRing,
  solvePuzzleSuccess,
} from '../features/world/special-room-generation.js';
import { isWorldActor } from './actor-rules.js';

const portsByRuntime = new WeakMap();

function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  }
  return selectors;
}

function createPorts(runtime) {
  return {
    world: liveSelectors(runtime, {
      dungeon: (current) => current.state.world.地牢,
      dungeonSize: (current) => current.state.world.地牢大小,
      currentFloor: (current) => current.state.world.当前层数,
      roomList: (current) => current.state.world.房间列表,
    }),
    game: {
      get sokobanTasks() {
        return runtime.state.game.推箱子任务列表;
      },
    },
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
    cellTypes: liveSelectors(runtime, {
      item: (current) => current.data.单元格类型.物品,
    }),
    types: liveSelectors(runtime, {
      chessPiece: (current) => current.types.棋子,
      treasureRing: (current) => current.types.寻宝戒指,
    }),
    registry: {
      get constructors() {
        return runtime.registry.constructors;
      },
    },
    spawning: liveSelectors(runtime, {
      chooseWeighted: (current) => current.rules.spawning.加权随机选择,
    }),
    rooms: liveSelectors(runtime, {
      isRegionAvailable: (current) => current.rules.rooms.区域是否空闲,
      placeRoom: (current) => current.rules.rooms.放置房间,
      connectRooms: (current) => current.rules.rooms.连接房间,
      generateCorridor: (current) => current.rules.rooms.生成走廊,
      generateRewards: (current) => current.rules.rooms.生成奖励,
    }),
    placement: liveSelectors(runtime, {
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
    }),
    sokoban: liveSelectors(runtime, {
      generatePuzzle: (current) => current.rules.sokoban.生成推箱子谜题,
    }),
    chess: liveSelectors(runtime, {
      generatePuzzle: (current) => current.rules.chess.生成解谜棋盘,
    }),
    generation: liveSelectors(runtime, {
      generateJarRoomContents: (current) => current.rules.generation.生成罐子房间内容,
      generatePlantRoomContents: (current) => current.rules.generation.生成植物房间内容,
      generateLibraryRoomContents: (current) => current.rules.generation.生成书库房间内容,
      generatePotionRoomContents: (current) => current.rules.generation.生成药水房内容,
    }),
    notifications: liveSelectors(runtime, {
      show: (current) => current.rules.notifications.显示通知,
      addLog: (current) => current.rules.notifications.添加日志,
    }),
    renderer: liveSelectors(runtime, {
      draw: (current) => current.rules.renderer.绘制,
    }),
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

/** Native-only assembly, including the guarded asynchronous puzzle branch. */
export function createWorldSpecialRoomGenerationPorts(runtime, actor) {
  if (
    runtime.players?.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    !isWorldActor(runtime, actor)
  )
    throw new TypeError('Native special-room generation requires a current physical actor');
  return createPorts(runtime);
}

export function solvePuzzleSuccessWithRuntime(runtime, room) {
  return solvePuzzleSuccess(getPorts(runtime), room);
}

export function generateSpecialRoomsWithRuntime(runtime, editorMode = false) {
  return generateSpecialRooms(getPorts(runtime), editorMode);
}

export function generateTreasureRingWithRuntime(runtime) {
  return generateTreasureRing(getPorts(runtime));
}

export function connectSpecialRoomWithRuntime(runtime, room) {
  return connectSpecialRoom(getPorts(runtime), room);
}
