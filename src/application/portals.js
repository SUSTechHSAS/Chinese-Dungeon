import {
  canMovePortalAdjacent,
  findPairedPortal,
  findPortalExit,
  findPortalExitVector,
} from '../features/world/portal-navigation.js';
import { getDefaultImmersivePortalId, processImmersivePortals } from '../features/world/immersive-portals.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const world = {};
  for (const [name, key] of [
    ['portals', '所有传送门'],
    ['dungeon', '地牢'],
    ['dungeonSize', '地牢大小'],
    ['monsters', '所有怪物'],
  ])
    Object.defineProperty(world, name, { enumerable: true, get: () => runtime.state.world[key] });

  return {
    world,
    cellTypes: {
      get room() {
        return runtime.data.单元格类型.房间;
      },
      get corridor() {
        return runtime.data.单元格类型.走廊;
      },
      get wall() {
        return runtime.data.单元格类型.墙壁;
      },
      get lockedDoor() {
        return runtime.data.单元格类型.上锁的门;
      },
      get item() {
        return runtime.data.单元格类型.物品;
      },
    },
    types: {
      get fence() {
        return runtime.types.栅栏;
      },
      get immersivePortal() {
        return runtime.types.沉浸式传送门;
      },
      get conveyor() {
        return runtime.types.传送带;
      },
    },
    placement: {
      get isAvailable() {
        return runtime.rules.placement.位置是否可用;
      },
    },
    loading: {
      get show() {
        return runtime.rules.loading.显示等待界面;
      },
      get hide() {
        return runtime.rules.loading.隐藏等待界面;
      },
    },
    platform: {
      get setTimeout() {
        return runtime.platform.setTimeout;
      },
    },
    rules: {
      portals: {
        get rotateVector() {
          return runtime.rules.portals.应用旋转;
        },
        get canMoveAdjacent() {
          return runtime.rules.portals.快速检查相邻移动;
        },
        get findPair() {
          return runtime.rules.portals.查找配对传送门;
        },
        get findExitVector() {
          return runtime.rules.portals.寻找传送门出口向量;
        },
        get vectorToAngle() {
          return runtime.rules.portals.向量到角度;
        },
        get rotateDirection() {
          return runtime.rules.portals.旋转方向;
        },
        get rotateWall() {
          return runtime.rules.portals.旋转墙壁属性;
        },
      },
      cloning: {
        get cloneCell() {
          return runtime.rules.cloning.克隆单元格;
        },
      },
      rooms: {
        get generateWalls() {
          return runtime.rules.rooms.生成墙壁;
        },
      },
      notifications: {
        get show() {
          return runtime.rules.notifications.显示通知;
        },
      },
      renderer: {
        get draw() {
          return runtime.rules.renderer.绘制;
        },
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function findPairedPortalWithRuntime(runtime, portal) {
  return findPairedPortal(getPorts(runtime), portal);
}

export function getDefaultImmersivePortalIdForRuntime(runtime, configuration) {
  return getDefaultImmersivePortalId(configuration, getPorts(runtime));
}

/** Preserve the legacy collection-state read while requiring its selected local actor. */
export function checkImmersivePortalCollectionWithRuntime(runtime, enterer, actor) {
  if (actor == null) throw new TypeError('Immersive portal collection requires an explicit actor');
  if (isWorldActor(runtime, actor)) return false;
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Immersive portal collection requires this runtime local actor');
  if (enterer !== '玩家') return false;
  actor.isTeleporting;
  return false;
}

export function findPortalExitWithRuntime(runtime, portal) {
  return findPortalExit(getPorts(runtime), portal);
}

export function findPortalExitVectorWithRuntime(runtime, portal) {
  return findPortalExitVector(getPorts(runtime), portal);
}

export function canMovePortalAdjacentWithRuntime(runtime, ...args) {
  return canMovePortalAdjacent(getPorts(runtime), ...args);
}

export function processImmersivePortalsWithRuntime(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Immersive portal projection requires this runtime local actor');
  return processImmersivePortals(actor, getPorts(runtime));
}
