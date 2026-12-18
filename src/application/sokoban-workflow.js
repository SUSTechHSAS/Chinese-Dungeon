import {
  checkSokobanPuzzleComplete,
  generateSokobanPuzzle,
  resolveSokobanPuzzle,
} from '../features/world/sokoban-workflow.js';
import { isWorldActor } from './actor-rules.js';

const portsByRuntime = new WeakMap();
function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries))
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  return selectors;
}
function createPorts(runtime) {
  return {
    world: liveSelectors(runtime, {
      dungeon: (current) => current.state.world.地牢,
      roomList: (current) => current.state.world.房间列表,
    }),
    game: liveSelectors(runtime, { isSifting: (current) => current.state.game.isSifting }),
    cellTypes: liveSelectors(runtime, {
      wall: (current) => current.data.单元格类型.墙壁,
      item: (current) => current.data.单元格类型.物品,
    }),
    constructors: liveSelectors(runtime, {
      levelGenerator: (current) => current.types.推箱子关卡生成器,
      boxGoal: (current) => current.types.推箱子目标,
      box: (current) => current.types.推箱子箱子,
    }),
    registry: {
      get constructors() {
        return runtime.registry.constructors;
      },
    },
    placement: liveSelectors(runtime, {
      clearRoom: (current) => current.rules.placement.清空房间内容,
      placeItemInCell: (current) => current.rules.placement.放置物品到单元格,
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
    }),
    generation: liveSelectors(runtime, {
      generateJarRoomContents: (current) => current.rules.generation.生成罐子房间内容,
    }),
    rooms: liveSelectors(runtime, {
      generateWalls: (current) => current.rules.rooms.生成墙壁,
      generateRewards: (current) => current.rules.rooms.生成奖励,
    }),
    notifications: liveSelectors(runtime, {
      addLog: (current) => current.rules.notifications.添加日志,
      show: (current) => current.rules.notifications.显示通知,
    }),
    renderer: liveSelectors(runtime, { draw: (current) => current.rules.renderer.绘制 }),
    sokoban: {
      get resolveSuccess() {
        return runtime.rules.sokoban.解谜成功_推箱子;
      },
    },
    get console() {
      return runtime.platform.console;
    },
  };
}
function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

/** Fresh scope-bound generation ports; gameplay puzzle resolution keeps its existing adapter. */
export function createWorldSokobanGenerationPorts(runtime, actor) {
  if (
    runtime.players?.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    !isWorldActor(runtime, actor)
  )
    throw new TypeError('Native Sokoban generation requires a current physical actor');
  return createPorts(runtime);
}
export function generateSokobanPuzzleWithRuntime(runtime, room, editorMode = false) {
  return generateSokobanPuzzle(getPorts(runtime), room, editorMode);
}
export function checkSokobanPuzzleCompleteWithRuntime(runtime, roomId) {
  return checkSokobanPuzzleComplete(getPorts(runtime), roomId);
}
export function resolveSokobanPuzzleWithRuntime(runtime, room) {
  return resolveSokobanPuzzle(getPorts(runtime), room);
}
