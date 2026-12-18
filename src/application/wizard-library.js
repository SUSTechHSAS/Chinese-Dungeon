import {
  checkWizardCrystalObjective,
  generateWizardFinalPortal,
} from '../features/world/wizard-library-objectives.js';
import { generateWizardLibrary } from '../features/world/wizard-library-generation.js';
import { generateWizardRuneCircleGroup } from '../features/world/wizard-library-population.js';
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
      shelf: (current) => current.types.书架,
      disguisedMonster: (current) => current.types.伪装怪物,
      merchant: (current) => current.types.神秘商人,
      fire: (current) => current.types.火焰物品,
      bombMonster: (current) => current.types.炸弹怪物,
      magicCrystal: (current) => current.types.魔法水晶,
      frozenMonster: (current) => current.types.冰冻怪物,
      thiefMonster: (current) => current.types.盗贼怪物,
      teleportMonster: (current) => current.types.瞬移怪物,
      summonerMonster: (current) => current.types.召唤师怪物,
      poison: (current) => current.types.毒液物品,
      corrosionMonster: (current) => current.types.腐蚀怪物,
      poisonCloudMonster: (current) => current.types.剧毒云雾怪物,
      runeCircle: (current) => current.types.符文圈,
      archmage: (current) => current.types.大魔法师,
      portal: (current) => current.types.折跃门,
    }),
    cellTypes: liveSelectors(runtime, {
      room: (current) => current.data.单元格类型.房间,
      wall: (current) => current.data.单元格类型.墙壁,
      upstairs: (current) => current.data.单元格类型.楼梯上楼,
      item: (current) => current.data.单元格类型.物品,
    }),
    rooms: liveSelectors(runtime, {
      place: (current) => current.rules.rooms.放置房间,
      connect: (current) => current.rules.rooms.连接房间,
      generateCorridor: (current) => current.rules.rooms.生成走廊,
      placeStairs: (current) => current.rules.rooms.放置楼梯,
      generateWalls: (current) => current.rules.rooms.生成墙壁,
      updateWalls: (current) => current.rules.rooms.更新房间墙壁,
    }),
    placement: liveSelectors(runtime, {
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
      placeMonsterInRoom: (current) => current.rules.placement.放置怪物到房间,
      placeItemInCell: (current) => current.rules.placement.放置物品到单元格,
      isPositionAvailable: (current) => current.rules.placement.位置是否可用,
    }),
    specialLevels: liveSelectors(runtime, {
      checkRoomConnectivity: (current) => current.rules.specialLevels.检查房间连通性,
      generateRuneCircles: (current) => current.rules.specialLevels.生成符文圈群组,
      generateFinalPortal: (current) => current.rules.specialLevels.生成最终传送门,
    }),
    stairIcons: liveSelectors(runtime, {
      up: (current) => current.state.render.楼梯图标.上楼,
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
    notifications: liveSelectors(runtime, {
      show: (current) => current.rules.notifications.显示通知,
    }),
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
    isMagicCrystal(item) {
      return item instanceof runtime.types.魔法水晶;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

/** Fresh native assembly only. Generation and persistent objectives bind their own lifetimes. */
export function createWorldWizardLibraryPorts(runtime, actor) {
  if (
    !runtime ||
    runtime.disposed ||
    runtime.players?.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    runtime.state.network?.联机模式 ||
    !isWorldActor(runtime, actor)
  )
    throw new TypeError('Native wizard library ports require a current physical actor');
  return Object.assign(createPorts(runtime), { actor });
}

export function generateWizardRuneCircleGroupLocally(runtime, room, quantity = 1) {
  return generateWizardRuneCircleGroup(getPorts(runtime), room, quantity);
}

export function generateWizardLibraryLocally(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Wizard library generation is bound to the local actor');
  return generateWizardLibrary(getPorts(runtime), actor);
}

export function checkWizardCrystalObjectiveLocally(runtime) {
  return checkWizardCrystalObjective(getPorts(runtime));
}

export function generateWizardFinalPortalLocally(runtime) {
  return generateWizardFinalPortal(getPorts(runtime));
}

export function generateWizardLibraryForRuntime(runtime) {
  return generateWizardLibraryLocally(runtime, getLocalActor(runtime));
}
