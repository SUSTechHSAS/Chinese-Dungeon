import { calculateMazeDistanceMap } from '../features/world/maze-dungeon-distance-map.js';
import { finalizeMazeDungeon } from '../features/world/maze-dungeon-finalization.js';
import { generateMazeRoomTraps } from '../features/world/maze-dungeon-traps.js';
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
    world: liveSelectors(runtime, {
      dungeonSize: (current) => current.state.world.地牢大小,
      roomMap: (current) => current.state.world.房间地图,
      roomList: (current) => current.state.world.房间列表,
      lockedRooms: (current) => current.state.world.上锁房间列表,
      currentFloor: (current) => current.state.world.当前层数,
      allMonsters: (current) => current.state.world.所有怪物,
      dungeon: (current) => current.state.world.地牢,
    }),
    game: {
      get settings() {
        return {
          get trapDensity() {
            return runtime.state.game.自定义游戏设置.陷阱密度;
          },
          get redBluePuzzleEnabled() {
            return runtime.state.game.自定义游戏设置.开启红蓝砖块谜题;
          },
        };
      },
      get sokobanTasks() {
        return runtime.state.game.推箱子任务列表;
      },
      get prng() {
        return runtime.state.game.prng;
      },
    },
    cellTypes: liveSelectors(runtime, {
      room: (current) => current.data.单元格类型.房间,
      corridor: (current) => current.data.单元格类型.走廊,
      wall: (current) => current.data.单元格类型.墙壁,
      lockedDoor: (current) => current.data.单元格类型.上锁的门,
      downstairs: (current) => current.data.单元格类型.楼梯下楼,
      upstairs: (current) => current.data.单元格类型.楼梯上楼,
    }),
    types: liveSelectors(runtime, {
      invisibleBoulderTrap: (current) => current.types.隐形落石陷阱,
      invisibleSpikeTrap: (current) => current.types.隐形地刺陷阱,
      rangedTrap: (current) => current.types.远射陷阱,
      invisibleBlindnessTrap: (current) => current.types.隐形失明陷阱,
      summonMonsterTrap: (current) => current.types.召唤怪物陷阱,
      flameTriggerTrap: (current) => current.types.烈焰触发陷阱,
      invisibleWormholeTrap: (current) => current.players?.localIsObserver ? null : current.types.隐形虫洞陷阱,
      steelLongSword: (current) => current.types.钢制长剑,
      patrolMonster: (current) => current.types.巡逻怪物,
    }),
    rooms: liveSelectors(runtime, {
      generateWalls: (current) => current.rules.rooms.生成墙壁,
      updateWalls: (current) => current.rules.rooms.更新房间墙壁,
      processLockedDoors: (current) => current.rules.rooms.处理上锁的门,
      generateKeys: (current) => current.rules.rooms.生成钥匙,
      placeStairs: (current) => current.rules.rooms.放置楼梯,
      generateGold: (current) => current.rules.rooms.生成金币,
    }),
    generation: liveSelectors(runtime, {
      ensureRoomsConnected: (current) => current.rules.generation.确保所有房间均已连接,
      calculateDistanceMap: (current) => current.rules.generation.计算距离图,
      generateTraps: (current) => current.rules.generation.生成陷阱,
      generateRedBlueSwitchPuzzle: (current) => current.rules.generation.生成红蓝开关谜题,
    }),
    caves: liveSelectors(runtime, {
      generateBarricades: (current) => current.rules.caves.生成路障,
    }),
    environment: liveSelectors(runtime, {
      generateEnvironment: (current) => current.rules.environment.全局生成环境,
      generateWaterMonster: (current) => current.rules.environment.生成水怪,
    }),
    placement: liveSelectors(runtime, {
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
      placeItemInCell: (current) => current.rules.placement.放置物品到单元格,
      placeMonsterInCell: (current) => current.rules.placement.放置怪物到单元格,
    }),
    spawning: liveSelectors(runtime, {
      chooseWeighted: (current) => current.rules.spawning.加权随机选择,
      generateItems: (current) => current.rules.spawning.生成物品,
      generateMonsters: (current) => current.rules.spawning.生成怪物,
    }),
    traps: liveSelectors(runtime, {
      generatePoisonGasGroup: (current) => current.rules.traps.生成毒气陷阱群,
    }),
    recipes: liveSelectors(runtime, {
      generateAndPlaceRandomScrolls: (current) => current.rules.recipes.生成并放置随机配方卷轴,
    }),
    loading: liveSelectors(runtime, {
      showWaiting: (current) => current.rules.loading.显示等待界面,
      hideWaiting: (current) => current.rules.loading.隐藏等待界面,
    }),
    canvas: liveSelectors(runtime, {
      updateInterface: (current) => current.rules.canvas.更新界面状态,
    }),
    camera: liveSelectors(runtime, {
      updateViewport: (current) => current.rules.camera.更新视口,
    }),
    minimap: liveSelectors(runtime, {
      draw: (current) => current.rules.minimap.绘制小地图,
    }),
    render: {
      get stairIcons() {
        return {
          up: runtime.state.render.楼梯图标.上楼,
          down: runtime.state.render.楼梯图标.下楼,
        };
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Maze dungeon finalization requires this runtime local actor');
}

/** A fresh native view of the shared floor; the actor is passed to the real finalizer. */
export function createWorldMazeDungeonFinalizationPorts(runtime, actor) {
  if (
    runtime.players?.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    !isWorldActor(runtime, actor)
  )
    throw new TypeError('Native maze finalization requires a current physical actor');
  return createPorts(runtime);
}

export function finalizeMazeDungeonWithActor(runtime, actor, editorMode = false) {
  requireLocalActor(runtime, actor);
  return finalizeMazeDungeon(getPorts(runtime), actor, editorMode);
}

export function finalizeMazeDungeonForRuntime(runtime, editorMode = false) {
  return finalizeMazeDungeonWithActor(runtime, getLocalActor(runtime), editorMode);
}

export function generateMazeRoomTrapsWithRuntime(runtime, room) {
  return generateMazeRoomTraps(getPorts(runtime), room);
}

export function calculateMazeDistanceMapWithRuntime(runtime, startX, startY) {
  return calculateMazeDistanceMap(getPorts(runtime), startX, startY);
}
