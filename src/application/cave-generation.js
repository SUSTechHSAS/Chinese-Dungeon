import {
  findCaveRegions,
  initializeCaveMap,
  iterateCaveCellularAutomaton,
  processCaveConnectivity,
  connectCaves,
} from '../features/world/cave-layout.js';
import {
  generateCaveScoreMap,
  placeCaveEntrances,
  placeCaveScoredContent,
} from '../features/world/cave-placement.js';
import { createCaveStair, generateCaveBarricades } from '../features/world/cave-structures.js';
import { generateCaveRecipeScrolls } from '../features/world/cave-population.js';
import { generateCaveDungeon } from '../features/world/cave-generation.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

const portsByRuntime = new WeakMap();

function liveSelectors(runtime, selectors) {
  const result = {};
  for (const [name, select] of Object.entries(selectors)) {
    Object.defineProperty(result, name, { enumerable: true, get: () => select(runtime) });
  }
  return result;
}

function liveState(runtime, entries) {
  const result = {};
  for (const [name, key] of Object.entries(entries)) {
    Object.defineProperty(result, name, {
      enumerable: true,
      get: () => runtime.state.world[key],
      set: (value) => {
        runtime.state.world[key] = value;
      },
    });
  }
  return result;
}

function createPorts(runtime, actor) {
  return {
    actor,
    world: liveState(runtime, {
      currentFloor: '当前层数',
      dungeonSize: '地牢大小',
      dungeon: '地牢',
      roomList: '房间列表',
      lockedRooms: '上锁房间列表',
      monsters: '所有怪物',
      doorInstances: '门实例列表',
      roomMap: '房间地图',
      visitedRooms: '已访问房间',
      timers: '所有计时器',
      currentWeather: '当前天气效果',
      generationMode: '地牢生成方式',
      monsterPlan: '怪物引入计划',
      itemPool: '物品池',
    }),
    game: {
      get settings() {
        return runtime.state.game.自定义游戏设置;
      },
      get isTutorialFloor() {
        return runtime.state.game.是否为教程层;
      },
    },
    types: liveSelectors(runtime, {
      cell: (current) => current.types.单元格,
      金币: (current) => current.types.金币,
      配方卷轴: (current) => current.types.配方卷轴,
      巡逻怪物: (current) => current.types.巡逻怪物,
      物品祭坛: (current) => current.types.物品祭坛,
      耐久祭坛: (current) => current.types.耐久祭坛,
      背包扩容祭坛: (current) => current.types.背包扩容祭坛,
      神龛: (current) => current.types.神龛,
      洗身砚: (current) => current.types.洗身砚,
      神秘商人: (current) => current.types.神秘商人,
      探险家: (current) => current.types.探险家,
      隐形落石陷阱: (current) => current.types.隐形落石陷阱,
      隐形地刺陷阱: (current) => current.types.隐形地刺陷阱,
      召唤怪物陷阱: (current) => current.types.召唤怪物陷阱,
      隐形失明陷阱: (current) => current.types.隐形失明陷阱,
      烈焰触发陷阱: (current) => current.types.烈焰触发陷阱,
      隐形虫洞陷阱: (current) => current.players?.localIsObserver ? null : current.types.隐形虫洞陷阱,
      木栅栏: (current) => current.types.木栅栏,
      石栅栏: (current) => current.types.石栅栏,
      铁栅栏: (current) => current.types.铁栅栏,
    }),
    data: {
      cellTypes: liveSelectors(runtime, {
        wall: (current) => current.data.单元格类型.墙壁,
        corridor: (current) => current.data.单元格类型.走廊,
        upstairs: (current) => current.data.单元格类型.楼梯上楼,
        downstairs: (current) => current.data.单元格类型.楼梯下楼,
      }),
      environmentTypes: liveSelectors(runtime, {
        lava: (current) => current.data.环境类型.岩浆,
      }),
      get activeMonsterState() {
        return runtime.data.怪物状态.活跃;
      },
      get colors() {
        return runtime.data.颜色表;
      },
    },
    render: {
      get stairs() {
        return {
          get up() {
            return runtime.state.render.楼梯图标.上楼;
          },
          get down() {
            return runtime.state.render.楼梯图标.下楼;
          },
        };
      },
      get icons() {
        return runtime.state.render.图标映射;
      },
    },
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
    caveRules: liveSelectors(runtime, {
      initializeMap: (current) => current.rules.caves.初始化洞穴地图,
      iterateCellularAutomaton: (current) => current.rules.caves.执行元细胞自动机迭代,
      processConnectivity: (current) => current.rules.caves.处理洞穴连通性,
      findRegions: (current) => current.rules.caves.寻找所有连通区域,
      connectCaves: (current) => current.rules.caves.连接两个洞穴,
      generateScoreMap: (current) => current.rules.caves.生成评分图,
      placeEntrances: (current) => current.rules.caves.放置地牢出入口,
      createStair: (current) => current.rules.caves.创建楼梯实例,
      generateBarricades: (current) => current.rules.caves.生成路障,
      placeScoredContent: (current) => current.rules.caves.使用评分图放置物品,
      generateRecipeScrolls: (current) => current.rules.caves.生成并放置洞穴配方卷轴,
    }),
    effects: {
      getStraightLine: () => runtime.rules.geometry.获取直线格子,
      positionAvailable: () => runtime.rules.placement.位置是否可用,
      placeItem: () => runtime.rules.placement.放置物品到单元格,
      placeMonster: () => runtime.rules.placement.放置怪物到单元格,
      quickAdjacentMove: () => runtime.rules.portals.快速检查相邻移动,
      generateFusionRecipe: () => runtime.rules.recipes.生成单个随机融合配方,
      switchFloor: () => runtime.rules.floors.切换楼层,
      findPlacement: () => runtime.rules.generation.寻找可放置位置,
      placeItemInCell: () => runtime.rules.placement.放置物品到单元格,
      resetGame: () => runtime.rules.lifecycle.重置所有游戏状态,
      notify: () => runtime.rules.notifications.显示通知,
      generateDungeon: () => runtime.rules.generation.生成地牢,
      generateEnvironment: () => runtime.rules.environment.全局生成环境,
      generateWaterMonster: () => runtime.rules.environment.生成水怪,
      generateGasTrapCluster: () => runtime.rules.traps.生成毒气陷阱群,
      generateWalls: () => runtime.rules.rooms.生成墙壁,
      updateViewport: () => runtime.rules.camera.更新视口,
      updateInterface: () => runtime.rules.canvas.更新界面状态,
    },
  };
}

function getPorts(runtime, actor) {
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Cave generation requires this runtime local actor');
  }
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, new WeakMap());
  const actors = portsByRuntime.get(runtime);
  if (!actors.has(actor)) actors.set(actor, createPorts(runtime, actor));
  return actors.get(actor);
}

export function getLocalCaveGenerationPorts(runtime, actor) {
  return getPorts(runtime, actor);
}

/** Native assembly never relaxes the original local-only compatibility gates. */
export function createWorldCaveGenerationPorts(runtime, actor) {
  if (
    runtime.players?.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    !isWorldActor(runtime, actor)
  )
    throw new TypeError('Native cave generation requires a current physical actor');
  return createPorts(runtime, actor);
}

export function generateCaveDungeonWithActor(runtime, actor) {
  return generateCaveDungeon(getPorts(runtime, actor));
}

export function generateCaveBarricadesWithActor(runtime, actor) {
  return generateCaveBarricades(getPorts(runtime, actor));
}

export function generateCaveRecipeScrollsWithActor(runtime, actor, caveArea, floor) {
  return generateCaveRecipeScrolls(getPorts(runtime, actor), caveArea, floor);
}

export function initializeCaveMapWithActor(runtime, actor, wallChance) {
  return initializeCaveMap(getPorts(runtime, actor), wallChance);
}

export function iterateCaveCellularAutomatonWithActor(runtime, actor) {
  return iterateCaveCellularAutomaton(getPorts(runtime, actor));
}

export function processCaveConnectivityWithActor(runtime, actor) {
  return processCaveConnectivity(getPorts(runtime, actor));
}

export function findCaveRegionsWithActor(runtime, actor, targetType) {
  return findCaveRegions(getPorts(runtime, actor), targetType);
}

export function connectCavesWithActor(runtime, actor, caveA, caveB) {
  return connectCaves(getPorts(runtime, actor), caveA, caveB);
}

export function generateCaveScoreMapWithActor(runtime, actor, criteria, options) {
  return generateCaveScoreMap(getPorts(runtime, actor), criteria, options);
}

export function placeCaveEntrancesWithActor(runtime, actor, scoreMap, usableArea) {
  return placeCaveEntrances(getPorts(runtime, actor), scoreMap, usableArea);
}

export function createCaveStairWithActor(runtime, actor, type) {
  return createCaveStair(getPorts(runtime, actor), type);
}

export function placeCaveScoredContentWithActor(runtime, actor, scoreMap, usableArea, type) {
  return placeCaveScoredContent(getPorts(runtime, actor), scoreMap, usableArea, type);
}

const localActor = (runtime) => getLocalActor(runtime);
export const generateCaveDungeonForRuntime = (runtime) =>
  generateCaveDungeonWithActor(runtime, localActor(runtime));
export const generateCaveBarricadesForRuntime = (runtime) =>
  generateCaveBarricadesWithActor(runtime, localActor(runtime));
export const generateCaveRecipeScrollsForRuntime = (runtime, area, floor) =>
  generateCaveRecipeScrollsWithActor(runtime, localActor(runtime), area, floor);
export const initializeCaveMapForRuntime = (runtime, wallChance) =>
  initializeCaveMapWithActor(runtime, localActor(runtime), wallChance);
export const iterateCaveCellularAutomatonForRuntime = (runtime) =>
  iterateCaveCellularAutomatonWithActor(runtime, localActor(runtime));
export const processCaveConnectivityForRuntime = (runtime) =>
  processCaveConnectivityWithActor(runtime, localActor(runtime));
export const findCaveRegionsForRuntime = (runtime, targetType) =>
  findCaveRegionsWithActor(runtime, localActor(runtime), targetType);
export const connectCavesForRuntime = (runtime, caveA, caveB) =>
  connectCavesWithActor(runtime, localActor(runtime), caveA, caveB);
export const generateCaveScoreMapForRuntime = (runtime, criteria, options) =>
  generateCaveScoreMapWithActor(runtime, localActor(runtime), criteria, options);
export const placeCaveEntrancesForRuntime = (runtime, scoreMap, usableArea) =>
  placeCaveEntrancesWithActor(runtime, localActor(runtime), scoreMap, usableArea);
export const createCaveStairForRuntime = (runtime, type) =>
  createCaveStairWithActor(runtime, localActor(runtime), type);
export const placeCaveScoredContentForRuntime = (runtime, scoreMap, usableArea, type) =>
  placeCaveScoredContentWithActor(runtime, localActor(runtime), scoreMap, usableArea, type);
