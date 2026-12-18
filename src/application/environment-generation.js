import {
  generateEnvironmentCluster,
  generateGlobalEnvironment,
  generateWaterMonsters,
} from '../features/world/environment-generation.js';

const portsByRuntime = new WeakMap();

function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  }
  return selectors;
}

function liveWorld(runtime, entries) {
  const world = {};
  for (const [name, field] of Object.entries(entries)) {
    Object.defineProperty(world, name, {
      enumerable: true,
      get: () => runtime.state.world[field],
    });
  }
  return world;
}

function createPorts(runtime) {
  return {
    world: liveWorld(runtime, {
      dungeonSize: '地牢大小',
      currentFloor: '当前层数',
      dungeon: '地牢',
      roomMap: '房间地图',
      roomList: '房间列表',
    }),
    data: {
      cellTypes: liveSelectors(runtime, {
        corridor: (current) => current.data.单元格类型.走廊,
        room: (current) => current.data.单元格类型.房间,
      }),
      environmentTypes: liveSelectors(runtime, {
        water: (current) => current.data.环境类型.水,
        bloodWater: (current) => current.data.环境类型.血水,
        grass: (current) => current.data.环境类型.草地,
        ice: (current) => current.data.环境类型.冰,
        lava: (current) => current.data.环境类型.岩浆,
      }),
    },
    types: liveSelectors(runtime, {
      waterMonster: (current) => current.types.水怪,
      shrub: (current) => current.types.灌木丛,
      flame: (current) => current.types.火焰物品,
    }),
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
    placement: {
      get positionAvailable() {
        return runtime.rules.placement.位置是否可用;
      },
      get placeMonster() {
        return runtime.rules.placement.放置怪物到单元格;
      },
      get placeItem() {
        return runtime.rules.placement.放置物品到单元格;
      },
    },
    environment: {
      get generateEnvironmentCluster() {
        return runtime.rules.environment.生成环境簇;
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function generateWaterMonstersWithRuntime(runtime) {
  return generateWaterMonsters(getPorts(runtime));
}

export function generateGlobalEnvironmentWithRuntime(runtime) {
  return generateGlobalEnvironment(getPorts(runtime));
}

export function generateEnvironmentClusterWithRuntime(runtime, centerX, centerY, environmentType) {
  return generateEnvironmentCluster(getPorts(runtime), centerX, centerY, environmentType);
}
