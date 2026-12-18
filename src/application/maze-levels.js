import { checkMazeRoomConnectivity } from '../features/world/maze-connectivity.js';
import { generateMazeExit } from '../features/world/maze-exit.js';
import { generateMazeLevel } from '../features/world/maze-generation.js';
import { generateMazeMonsters } from '../features/world/maze-population.js';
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

function createPorts(runtime) {
  return {
    get world() {
      return runtime.state.world;
    },
    get colors() {
      return runtime.data.颜色表;
    },
    constructors: liveSelectors(runtime, {
      cell: (current) => current.types.单元格,
      minotaur: (current) => current.types.米诺陶,
      healingPotion: (current) => current.types.治疗药水,
    }),
    cellTypes: liveSelectors(runtime, {
      corridor: (current) => current.data.单元格类型.走廊,
      wall: (current) => current.data.单元格类型.墙壁,
      room: (current) => current.data.单元格类型.房间,
      upstairs: (current) => current.data.单元格类型.楼梯上楼,
      downstairs: (current) => current.data.单元格类型.楼梯下楼,
    }),
    monsterStates: liveSelectors(runtime, {
      active: (current) => current.data.怪物状态.活跃,
    }),
    rooms: liveSelectors(runtime, {
      generateWalls: (current) => current.rules.rooms.生成墙壁,
      placeStairs: (current) => current.rules.rooms.放置楼梯,
    }),
    placement: liveSelectors(runtime, {
      placeMonsterInCell: (current) => current.rules.placement.放置怪物到单元格,
      placeItemInCell: (current) => current.rules.placement.放置物品到单元格,
      isPositionAvailable: (current) => current.rules.placement.位置是否可用,
    }),
    specialLevels: liveSelectors(runtime, {
      generateMonsters: (current) => current.rules.specialLevels.生成迷宫怪物,
    }),
    stairIcons: liveSelectors(runtime, {
      up: (current) => current.state.render.楼梯图标.上楼,
      down: (current) => current.state.render.楼梯图标.下楼,
    }),
    floors: liveSelectors(runtime, {
      switch: (current) => current.rules.floors.切换楼层,
    }),
    camera: liveSelectors(runtime, {
      updateViewport: (current) => current.rules.camera.更新视口,
    }),
    canvas: liveSelectors(runtime, {
      updateInterface: (current) => current.rules.canvas.更新界面状态,
    }),
    renderer: liveSelectors(runtime, {
      draw: (current) => current.rules.renderer.绘制,
    }),
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime)) throw new TypeError('Maze operations are bound to the local actor');
}

/** Fresh native generation ports; the original local-only operations keep their gate and cache. */
export function createWorldMazeLevelPorts(runtime, actor) {
  if (
    !runtime ||
    runtime.disposed ||
    runtime.state.network?.联机模式 ||
    runtime.players?.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    !isWorldActor(runtime, actor)
  )
    throw new TypeError('Native maze-level ports require a current physical actor and Host');
  const ports = createPorts(runtime);
  Object.defineProperty(ports, 'actor', { enumerable: true, value: actor });
  return ports;
}

export function generateMazeLevelLocally(runtime, actor) {
  requireLocalActor(runtime, actor);
  return generateMazeLevel(actor, getPorts(runtime));
}

export function generateMazeMonstersLocally(runtime, actor, quantity) {
  requireLocalActor(runtime, actor);
  return generateMazeMonsters(actor, getPorts(runtime), quantity);
}

export function generateMazeExitLocally(runtime, x, y) {
  return generateMazeExit(getPorts(runtime), x, y);
}

export function checkMazeRoomConnectivityLocally(runtime, room) {
  return checkMazeRoomConnectivity(getPorts(runtime), room);
}

export function generateMazeLevelForRuntime(runtime) {
  return generateMazeLevelLocally(runtime, getLocalActor(runtime));
}
