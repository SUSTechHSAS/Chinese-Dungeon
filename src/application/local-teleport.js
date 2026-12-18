import { runtimeDateNow } from './runtime-clock.js';

import {
  deleteTeleportPoint,
  executeTeleportPoint,
  inspectTeleportMenuAccess,
  saveTeleportPoint,
} from '../features/teleport/points.js';
import { closeTeleportMenu, openTeleportMenu, refreshTeleportMenu } from '../ui/teleport/menu.js';
import { getLocalActor } from './actor-directory.js';
import { hasNativePlayerAuthority } from './network-player-lifecycle.js';
import {
  saveNetworkTeleportPoint,
  openNetworkTeleportMenu,
  refreshNetworkTeleportMenu,
  closeNetworkTeleportMenu,
  executeNetworkTeleportPoint,
  deleteNetworkTeleportPoint,
} from './network-teleport.js';

const contexts = new WeakMap();

function createLocalContext(runtime) {
  const world = {
    get teleportPoints() {
      return runtime.state.world.传送点列表;
    },
    get currentFloor() {
      return runtime.state.world.当前层数;
    },
    get currentWeather() {
      return runtime.state.world.当前天气效果;
    },
    get roomMap() {
      return runtime.state.world.房间地图;
    },
    get rooms() {
      return runtime.state.world.房间列表;
    },
    get dungeon() {
      return runtime.state.world.地牢;
    },
  };
  const game = {
    get developerMode() {
      return runtime.state.game.开发者模式;
    },
    get customTeleportDisabled() {
      return runtime.state.game.自定义游戏设置.禁用传送菜单;
    },
    get globalTeleportDisabled() {
      return runtime.state.game.自定义全局设置.禁用传送菜单;
    },
    get survivalChallenge() {
      return runtime.state.game.生存挑战激活;
    },
    get mode() {
      return runtime.state.game.游戏状态;
    },
  };
  const effects = {
    get notify() {
      return runtime.rules.notifications.显示通知;
    },
    get addLog() {
      return runtime.rules.notifications.添加日志;
    },
    now() {
      return runtimeDateNow(runtime);
    },
    get random() {
      return runtime.state.game.prng;
    },
    get setTimeout() {
      return runtime.platform.setTimeout;
    },
  };
  const data = {
    get maxTeleportPoints() {
      return runtime.data.最大传送点数量;
    },
    get cellTypes() {
      return {
        get wall() {
          return runtime.data.单元格类型.墙壁;
        },
        get lockedDoor() {
          return runtime.data.单元格类型.上锁的门;
        },
      };
    },
  };
  const platform = {
    get prompt() {
      return runtime.platform.prompt;
    },
  };
  const commands = {
    get closeMenu() {
      return runtime.rules.teleport.关闭传送菜单;
    },
    get failChallenge() {
      return runtime.rules.challenges.处理挑战失败;
    },
    get switchFloor() {
      return runtime.rules.floors.切换楼层;
    },
    get updateViewport() {
      return runtime.rules.camera.更新视口;
    },
    get render() {
      return runtime.rules.renderer.绘制;
    },
    get updateIndicators() {
      return runtime.rules.indicators.更新物体指示器;
    },
  };
  const pointsPorts = { world, game, effects, data, platform, commands };
  const menuPorts = {
    getDocument: () => runtime.platform.document,
    get teleportPoints() {
      return runtime.state.world.传送点列表;
    },
    get commandLineMode() {
      return runtime.state.game.命令行模式开启;
    },
    get requestAnimationFrame() {
      return runtime.platform.requestAnimationFrame;
    },
    get setTimeout() {
      return runtime.platform.setTimeout;
    },
    savePoint: () => runtime.rules.teleport.保存传送点.call(void 0),
    refreshMenu: () => runtime.rules.teleport.刷新传送菜单.call(void 0),
    executePoint: (id) => runtime.rules.teleport.执行传送.call(void 0, id),
    deletePoint: (id) => runtime.rules.teleport.删除传送点.call(void 0, id),
  };
  return {
    actor: getLocalActor(runtime),
    pointsPorts,
    menuPorts,
  };
}

function localContext(runtime) {
  if (!contexts.has(runtime)) contexts.set(runtime, createLocalContext(runtime));
  return contexts.get(runtime);
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Teleport operations require this runtime local actor');
}

export function saveLocalTeleportPoint(runtime) {
  if (hasNativePlayerAuthority(runtime)) return saveNetworkTeleportPoint(runtime);
  const { actor, pointsPorts } = localContext(runtime);
  requireLocalActor(runtime, actor);
  return saveTeleportPoint(actor, pointsPorts);
}

export function openLocalTeleportMenu(runtime) {
  if (hasNativePlayerAuthority(runtime)) return openNetworkTeleportMenu(runtime);
  const { actor, pointsPorts, menuPorts } = localContext(runtime);
  requireLocalActor(runtime, actor);
  const access = inspectTeleportMenuAccess(pointsPorts);
  if (!access.allowed) return access.result;
  return openTeleportMenu(actor, menuPorts);
}

export function refreshLocalTeleportMenu(runtime) {
  if (hasNativePlayerAuthority(runtime)) return refreshNetworkTeleportMenu(runtime);
  return refreshTeleportMenu(localContext(runtime).menuPorts);
}

export function closeLocalTeleportMenu(runtime) {
  if (hasNativePlayerAuthority(runtime)) return closeNetworkTeleportMenu(runtime);
  const { actor, menuPorts } = localContext(runtime);
  requireLocalActor(runtime, actor);
  return closeTeleportMenu(actor, menuPorts);
}

export function executeLocalTeleportPoint(runtime, pointId) {
  if (hasNativePlayerAuthority(runtime)) return executeNetworkTeleportPoint(runtime, pointId);
  const { actor, pointsPorts } = localContext(runtime);
  requireLocalActor(runtime, actor);
  return executeTeleportPoint(actor, pointId, pointsPorts);
}

export function deleteLocalTeleportPoint(runtime, pointId) {
  if (hasNativePlayerAuthority(runtime)) return deleteNetworkTeleportPoint(runtime, pointId);
  return deleteTeleportPoint(pointId, localContext(runtime).pointsPorts);
}
