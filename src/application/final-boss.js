import { generateFinalBossLevel } from '../features/world/final-boss-generation.js';
import {
  attachRoyalGuardDeathPortal,
  generateFinalBossPortal,
} from '../features/world/final-boss-objectives.js';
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
  const ports = {
    get world() {
      return runtime.state.world;
    },
    constructors: liveSelectors(runtime, {
      cell: (current) => current.types.单元格,
      bloodAxe: (current) => current.types.嗜血战斧,
      masterEnchantmentScroll: (current) => current.types.大师附魔卷轴,
      mithrilArmor: (current) => current.types.秘银锁甲,
      gravityHammer: (current) => current.types.重力锤,
      meteorStaff: (current) => current.types.陨石法杖,
      chargedWand: (current) => current.types.充能魔杖,
      guardianArmor: (current) => current.types.守卫者盔甲,
      whetstone: (current) => current.types.磨刀石,
      energyPotion: (current) => current.types.能量药水,
      healingPotion: (current) => current.types.治疗药水,
      firstAidBandage: (current) => current.types.急救绷带,
      turtlePotion: (current) => current.types.神龟药水,
      berserkPotion: (current) => current.types.狂暴药水,
      timeScroll: (current) => current.types.时间卷轴,
      stealthBoots: (current) => current.types.潜行靴子,
      gold: (current) => current.types.金币,
      portal: (current) => current.types.传送门,
      royalGuard: (current) => current.types.皇家守卫,
      throneGuardian: (current) => current.types.王座守护者,
    }),
    cellTypes: liveSelectors(runtime, {
      item: (current) => current.data.单元格类型.物品,
      upstairs: (current) => current.data.单元格类型.楼梯上楼,
    }),
    monsterStates: liveSelectors(runtime, {
      sleeping: (current) => current.data.怪物状态.休眠,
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
      placeMonsterInCell: (current) => current.rules.placement.放置怪物到单元格,
      placeItemInCell: (current) => current.rules.placement.放置物品到单元格,
      isPositionAvailable: (current) => current.rules.placement.位置是否可用,
    }),
    specialLevels: liveSelectors(runtime, {
      generateFinalPortal: (current) => current.rules.specialLevels.生成通往大首领的传送门,
    }),
    guard: liveSelectors(runtime, {
      getDamageMethod: (current) => current.types.皇家守卫.prototype.受伤,
    }),
    stairIcons: liveSelectors(runtime, {
      up: (current) => current.state.render.楼梯图标.上楼,
    }),
    camera: liveSelectors(runtime, {
      updateViewport: (current) => current.rules.camera.更新视口,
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
    attachGuardDeathPortal(guard) {
      attachRoyalGuardDeathPortal(ports, guard);
    },
  };
  return ports;
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

/** Fresh native assembly; shared guard objectives must not retain generation-only ports. */
export function createWorldFinalBossPorts(runtime, actor) {
  if (
    !runtime ||
    runtime.disposed ||
    runtime.players?.localIsObserver !== true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    runtime.state.network?.联机模式 ||
    !isWorldActor(runtime, actor)
  )
    throw new TypeError('Native final boss ports require a current physical actor');
  return Object.assign(createPorts(runtime), { actor });
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Final boss operations are bound to the local actor');
}

export function generateFinalBossLocally(runtime, actor) {
  requireLocalActor(runtime, actor);
  return generateFinalBossLevel(getPorts(runtime), actor);
}

export function generateFinalBossPortalLocally(runtime, actor, x, y) {
  requireLocalActor(runtime, actor);
  return generateFinalBossPortal(getPorts(runtime), actor, x, y);
}

export function generateFinalBossForRuntime(runtime) {
  return generateFinalBossLocally(runtime, getLocalActor(runtime));
}

export function generateFinalBossPortalForRuntime(runtime, x, y) {
  return generateFinalBossPortalLocally(runtime, getLocalActor(runtime), x, y);
}
