import { generateSunkenMaze } from '../features/world/sunken-maze-generation.js';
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
    constructors: liveSelectors(runtime, {
      cell: (current) => current.types.单元格,
      key: (current) => current.types.钥匙,
      explorer: (current) => current.types.探险家,
      itemAltar: (current) => current.types.物品祭坛,
      frozenMonster: (current) => current.types.冰冻怪物,
      armoredMonster: (current) => current.types.盔甲怪物,
      frostStaff: (current) => current.types.冰霜法杖,
      bombMonster: (current) => current.types.炸弹怪物,
      flamethrower: (current) => current.types.喷火枪,
      bomb: (current) => current.types.炸弹,
      cactusMonster: (current) => current.types.仙人掌怪物,
      corrosionMonster: (current) => current.types.腐蚀怪物,
      poisonDagger: (current) => current.types.剧毒匕首,
      teleportMonster: (current) => current.types.瞬移怪物,
      agileMonster: (current) => current.types.敏捷怪物,
      invisibilityPotion: (current) => current.types.隐身药水,
      disguiseMonster: (current) => current.types.伪装怪物,
      item: (current) => current.types.物品,
      archmage: (current) => current.types.大魔法师,
      trueWordScroll: (current) => current.types.真言卷轴,
    }),
    cellTypes: liveSelectors(runtime, {
      door: (current) => current.data.单元格类型.门,
      lockedDoor: (current) => current.data.单元格类型.上锁的门,
      downstairs: (current) => current.data.单元格类型.楼梯下楼,
    }),
    rooms: liveSelectors(runtime, {
      place: (current) => current.rules.rooms.放置房间,
      connect: (current) => current.rules.rooms.连接房间,
      generateCorridor: (current) => current.rules.rooms.生成走廊,
      generateWalls: (current) => current.rules.rooms.生成墙壁,
      updateWalls: (current) => current.rules.rooms.更新房间墙壁,
      placeStairs: (current) => current.rules.rooms.放置楼梯,
    }),
    placement: liveSelectors(runtime, {
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
      placeMonsterInRoom: (current) => current.rules.placement.放置怪物到房间,
      placeItemInCell: (current) => current.rules.placement.放置物品到单元格,
    }),
    get console() {
      return runtime.platform.console;
    },
    stairIcons: liveSelectors(runtime, {
      down: (current) => current.state.render.楼梯图标.下楼,
    }),
    get updateViewport() {
      return runtime.rules.camera.更新视口;
    },
    get updateInterface() {
      return runtime.rules.canvas.更新界面状态;
    },
  };
}

function getLocalBasePorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

/** Own-property native ports, not the cached local prototype or an observer actor bridge. */
export function createWorldSunkenMazePorts(runtime, actor) {
  if (
    !runtime ||
    runtime.disposed ||
    runtime.state.network?.联机模式 ||
    runtime.players?.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    !isWorldActor(runtime, actor)
  )
    throw new TypeError('Native sunken-maze ports require a current physical actor and Host');
  const ports = createPorts(runtime);
  Object.defineProperty(ports, 'actor', { enumerable: true, value: actor });
  return ports;
}

export function generateSunkenMazeLocally(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Sunken maze generation is bound to the local actor');
  const ports = Object.create(getLocalBasePorts(runtime));
  Object.defineProperty(ports, 'actor', { enumerable: true, value: actor });
  return generateSunkenMaze(ports);
}

export function generateSunkenMazeForRuntime(runtime) {
  return generateSunkenMazeLocally(runtime, getLocalActor(runtime));
}
