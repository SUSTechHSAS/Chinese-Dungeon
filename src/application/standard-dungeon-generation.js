import { generateStandardDungeon } from '../features/world/standard-dungeon-generation.js';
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

function createPorts(runtime, actor) {
  return {
    actor,
    world: liveWorldState(runtime, {
      generationMode: '地牢生成方式',
      dungeonSize: '地牢大小',
      maxRooms: '最大房间数',
      currentFloor: '当前层数',
      dungeon: '地牢',
      roomMap: '房间地图',
      roomList: '房间列表',
      lockedRooms: '上锁房间列表',
      monsters: '所有怪物',
      visitedRooms: '已访问房间',
    }),
    settings: liveSelectors(runtime, {
      initialDungeonSize: (current) => current.state.game.自定义游戏设置.地牢初始大小,
      initialRoomCount: (current) => current.state.game.自定义游戏设置.初始房间数量,
    }),
    roomSizeRange: {
      get 0() {
        return runtime.data.房间尺寸范围[0];
      },
      get 1() {
        return runtime.data.房间尺寸范围[1];
      },
    },
    game: {
      get redBluePuzzleEnabled() {
        return runtime.state.game.自定义游戏设置.开启红蓝砖块谜题;
      },
      get sokobanTasks() {
        return runtime.state.game.推箱子任务列表;
      },
      set sokobanTasks(value) {
        runtime.state.game.推箱子任务列表 = value;
      },
    },
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
    cellTypes: liveSelectors(runtime, {
      downstairs: (current) => current.data.单元格类型.楼梯下楼,
      upstairs: (current) => current.data.单元格类型.楼梯上楼,
    }),
    types: liveSelectors(runtime, {
      cell: (current) => current.types.单元格,
      steelLongSword: (current) => current.types.钢制长剑,
      patrolMonster: (current) => current.types.巡逻怪物,
    }),
    rooms: liveSelectors(runtime, {
      placeRoom: (current) => current.rules.rooms.放置房间,
      isRegionAvailable: (current) => current.rules.rooms.区域是否空闲,
      connectRooms: (current) => current.rules.rooms.连接房间,
      generateCorridor: (current) => current.rules.rooms.生成走廊,
      addExtraCorridors: (current) => current.rules.rooms.添加额外走廊,
      generateSpecialRooms: (current) => current.rules.rooms.生成特殊房间,
      generateWalls: (current) => current.rules.rooms.生成墙壁,
      processLockedDoors: (current) => current.rules.rooms.处理上锁的门,
      generateKeys: (current) => current.rules.rooms.生成钥匙,
      generateTreasureRing: (current) => current.rules.rooms.生成寻宝戒指,
      generateGold: (current) => current.rules.rooms.生成金币,
      updateRoomWalls: (current) => current.rules.rooms.更新房间墙壁,
      placeStairs: (current) => current.rules.rooms.放置楼梯,
    }),
    caves: liveSelectors(runtime, {
      generateDungeon: (current) => current.rules.caves.生成洞穴地牢,
      generateBarricades: (current) => current.rules.caves.生成路障,
    }),
    generation: liveSelectors(runtime, {
      generateMazeDungeon: (current) => current.rules.generation.生成迷宫地牢,
      generateRedBlueSwitchPuzzle: (current) => current.rules.generation.生成红蓝开关谜题,
      calculateDistanceMap: (current) => current.rules.generation.计算距离图,
      generateTraps: (current) => current.rules.generation.生成陷阱,
    }),
    spawning: liveSelectors(runtime, {
      generateItems: (current) => current.rules.spawning.生成物品,
      generateMonsters: (current) => current.rules.spawning.生成怪物,
    }),
    recipes: liveSelectors(runtime, {
      generateRandomScrolls: (current) => current.rules.recipes.生成并放置随机配方卷轴,
    }),
    environment: liveSelectors(runtime, {
      generateEnvironment: (current) => current.rules.environment.全局生成环境,
      generateWaterMonster: (current) => current.rules.environment.生成水怪,
    }),
    placement: liveSelectors(runtime, {
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
    }),
    render: {
      get stairIcons() {
        return {
          up: runtime.state.render.楼梯图标.上楼,
          down: runtime.state.render.楼梯图标.下楼,
        };
      },
    },
    loading: liveSelectors(runtime, {
      showWaiting: (current) => current.rules.loading.显示等待界面,
      hideWaiting: (current) => current.rules.loading.隐藏等待界面,
    }),
    camera: liveSelectors(runtime, {
      updateViewport: (current) => current.rules.camera.更新视口,
    }),
    canvas: liveSelectors(runtime, {
      updateInterface: (current) => current.rules.canvas.更新界面状态,
    }),
    get console() {
      return runtime.platform.console;
    },
  };
}

function getPorts(runtime, actor) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, new WeakMap());
  const actors = portsByRuntime.get(runtime);
  if (!actors.has(actor)) actors.set(actor, createPorts(runtime, actor));
  return actors.get(actor);
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Standard dungeon generation requires this runtime local actor');
}

/** Fresh native ports only; nested actor-local rules are rebound by the world generator. */
export function createWorldStandardDungeonGenerationPorts(runtime, actor) {
  if (
    runtime.players?.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    !isWorldActor(runtime, actor)
  )
    throw new TypeError('Native standard generation requires a current physical actor');
  return createPorts(runtime, actor);
}

export function generateStandardDungeonWithActor(runtime, actor, editorMode = false) {
  requireLocalActor(runtime, actor);
  return generateStandardDungeon(getPorts(runtime, actor), editorMode);
}

export function generateStandardDungeonForRuntime(runtime, editorMode = false) {
  return generateStandardDungeonWithActor(runtime, getLocalActor(runtime), editorMode);
}
