import { placeLocalNetworkItem } from './network-item-placement.js';
import { dispatchItemTarget } from '../features/player/item-targeting.js';
import {
  getCanvasClickMovementPath,
  placeOfflineCanvasObstacle,
} from '../features/player/canvas-click-actions.js';
import { dismissCanvasClickOverlay } from '../ui/input/click-overlays.js';
import { getLocalActor } from './actor-directory.js';
import { handleLocalObstacleClick } from './world-actor-obstacles.js';
import { movementInputPosition } from '../features/rendering/movement-animation.js';

export const id = 'application/canvas-click';

const portsByRuntime = new WeakMap();

function createClickOverlayPorts(runtime) {
  return {
    isInventoryVisible: () => runtime.state.ui.界面可见性.背包,
    toggleInventory: () => runtime.rules.inventory.切换背包显示.call(void 0),
    getDocument: () => runtime.platform.document,
    isTutorialHintVisible: () => runtime.state.ui.教程提示已显示,
    closeTutorialHint: () => runtime.rules.tutorial.关闭教程提示.call(void 0),
    toggleSettingsMenu: () => runtime.rules.settings.切换设置菜单.call(void 0),
    closeTutorialReplay: () => runtime.rules.tutorial.关闭教程回放窗口.call(void 0),
  };
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Canvas click only has the existing local-player capability');
  }
  return actor;
}

function createPorts(runtime, actor) {
  function assertActor(target) {
    if (target !== actor) throw new TypeError('Local canvas click capability received a foreign actor');
  }

  return {
    placeSelectedObstacle(target, clientX, clientY) {
      assertActor(target);
      return handleLocalObstacleClick(runtime, target, clientX, clientY);
    },
    getCanvasRect(target) {
      assertActor(target);
      return runtime.view.canvas.getBoundingClientRect();
    },
    getViewportOffsetX(target) {
      assertActor(target);
      return runtime.state.render.视口偏移X;
    },
    getViewportOffsetY(target) {
      assertActor(target);
      return runtime.state.render.视口偏移Y;
    },
    getPathViewportOffsetX(target) {
      assertActor(target);
      return runtime.state.render.当前相机X ?? runtime.state.render.视口偏移X;
    },
    getPathViewportOffsetY(target) {
      assertActor(target);
      return runtime.state.render.当前相机Y ?? runtime.state.render.视口偏移Y;
    },
    getCellSize(target) {
      assertActor(target);
      return runtime.state.game.单元格大小;
    },
    getPathStart(target) {
      assertActor(target);
      return movementInputPosition(target);
    },
    getPositionAvailable(target) {
      assertActor(target);
      return runtime.rules.placement.位置是否可用;
    },
    createPlacedObstacle(target, config) {
      assertActor(target);
      return new runtime.types.已放置的障碍物(config);
    },
    getPlaceItem(target) {
      assertActor(target);
      return runtime.rules.placement.放置物品到单元格;
    },
    getNotification(target) {
      assertActor(target);
      return runtime.rules.notifications.显示通知;
    },
    isPortableObstacle(target, item) {
      assertActor(target);
      return item instanceof runtime.types.便携障碍物;
    },
    getDestroyInventoryItem(target) {
      assertActor(target);
      return runtime.rules.inventory.处理销毁物品;
    },
    getRefreshInventory(target) {
      assertActor(target);
      return runtime.rules.inventory.更新背包显示;
    },
    getRefreshEquipment(target) {
      assertActor(target);
      return runtime.rules.equipment.更新装备显示;
    },
    getCell(target, y, x) {
      assertActor(target);
      return runtime.state.world.地牢?.[y]?.[x];
    },
    getDownStairType(target) {
      assertActor(target);
      return runtime.data.单元格类型.楼梯下楼;
    },
    getUpStairType(target) {
      assertActor(target);
      return runtime.data.单元格类型.楼梯上楼;
    },
    getPathfinder(target) {
      assertActor(target);
      return runtime.rules.pathfinding.广度优先搜索路径;
    },
    getRoomId(target, y, x) {
      assertActor(target);
      return runtime.state.world.房间地图?.[y]?.[x];
    },
    isRoomVisited(target, roomId) {
      assertActor(target);
      return runtime.state.world.已访问房间?.has(roomId) ?? false;
    },
  };
}

function getPorts(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime, localActor));
  return portsByRuntime.get(runtime);
}

export function install($game) {
  $game.defineFunction('处理点击', function 处理点击(clientX, clientY) {
    const actor = getLocalActor($game);
    if (placeLocalNetworkItem($game, actor, clientX, clientY)) return;
    if (
      $game.state.game.游戏状态 !== '游戏中' &&
      $game.state.game.游戏状态 !== '图鉴' &&
      $game.state.game.游戏状态 !== '地图编辑器' &&
      $game.state.game.游戏状态 !== '编辑器游玩'
    )
      return;

    if (dispatchItemTarget(actor, clientX, clientY)) return;
    if (dismissCanvasClickOverlay(createClickOverlayPorts($game))) return;

    if (actor.isPlacingObstacle) {
      placeOfflineCanvasObstacle(actor, clientX, clientY, getPorts($game, actor));
      return;
    }
    if ($game.state.game.游戏状态 === '地图编辑器') return;
    if ($game.state.game.游戏设置.禁用点击移动) return;

    const path = getCanvasClickMovementPath(actor, clientX, clientY, getPorts($game, actor));
    if (path.length > 0) {
      $game.state.game.moveQueue = path;
      $game.rules.automove.startAutoMove.call(void 0);
    }
  });
}
