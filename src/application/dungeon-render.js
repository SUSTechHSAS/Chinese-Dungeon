import { getLocalCellRenderPorts } from './cell-render.js';
import { getLocalDrawPathForRuntime } from './path-overlay.js';
import { drawDungeonFrame } from '../rendering/dungeon-frame.js';
import { getLocalActor } from './actor-directory.js';
import { getRemoteDungeonPets } from './world-pet-presence.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';
import { readNetworkInputFeedback } from './network-input-feedback.js';
import { getNetworkMovementPreviewCells } from './network-local-movement.js';
import { PARTY_WALK_THROUGH_CAPABILITY } from '../features/network/action-parity.js';

const localPorts = new WeakMap();

function cameraPorts(runtime) {
  return {
    get x() {
      return runtime.state.render.当前相机X;
    },
    get y() {
      return runtime.state.render.当前相机Y;
    },
    get offsetX() {
      return runtime.state.render.视口偏移X;
    },
    get offsetY() {
      return runtime.state.render.视口偏移Y;
    },
    get size() {
      return runtime.state.render.相机显示边长;
    },
  };
}

/** Viewer-owned exploration/resources are separate from shared world and local camera presentation. */
export function getLocalDungeonRenderPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    localPorts.set(runtime, {
      actor,
      camera: cameraPorts(runtime),
      get ctx() {
        return runtime.view.ctx;
      },
      get canvas() {
        return runtime.view.canvas;
      },
      get world() {
        return runtime.state.world;
      },
      get previewCells() {
        return getNetworkMovementPreviewCells(runtime);
      },
      get types() {
        return runtime.types;
      },
      get icons() {
        return runtime.state.render.图标映射;
      },
      get cellSize() {
        return runtime.state.game.单元格大小;
      },
      get mode() {
        return runtime.state.game.游戏状态;
      },
      get options() {
        return runtime.state.game.游戏设置;
      },
      get terminal() {
        return runtime.state.game.命令行模式开启;
      },
      get developer() {
        return runtime.state.game.开发者模式;
      },
      get playerAnimation() {
        return actor.playerAnimation;
      },
      get playerInputFeedback() {
        return readNetworkInputFeedback(runtime);
      },
      get editor() {
        return runtime.state.editor.编辑器状态;
      },
      get clipboard() {
        return runtime.state.editor.编辑器剪贴板;
      },
      get deathMarkers() {
        return runtime.state.game.待绘制死亡标记;
      },
      get moveQueue() {
        return runtime.state.game.moveQueue;
      },
      get remotePlayers() {
        return runtime.state.network.其他玩家列表;
      },
      get partyWalkThrough() {
        return runtime.session?.hasCapability?.(PARTY_WALK_THROUGH_CAPABILITY) === true;
      },
      get pings() {
        return runtime.party?.pings ?? [];
      },
      get chats() {
        return runtime.party?.chats ?? [];
      },
      get localPlayerId() {
        return runtime.state.network.本地玩家ID;
      },
      get localPosition() {
        return getLocalActor(runtime).position;
      },
      get interactKey() {
        return runtime.state.game.游戏设置.热键绑定?.互动 ?? 'f';
      },
      get devicePixelRatio() {
        return runtime.platform.window.devicePixelRatio;
      },
      get clock() {
        return Date;
      },
      effects: {
        getRemotePets: () => () => getRemoteDungeonPets(runtime),
        getIsCellVisible: () => (x, y) => isLocalDungeonCellVisible(runtime, x, y),
        getDrawCell: () => {
          const ports = getLocalCellRenderPorts(runtime);
          return (cell) => Reflect.apply(ports.effects.getCellMethod(ports.actor), undefined, [cell, '绘制']);
        },
        getSyncContext: () => runtime.rules.canvas.同步Ctx缓存到真实值,
        getCellTypeName: () => runtime.rules.renderer.获取单元格类名,
        getDrawIcon: () => runtime.rules.icons.drawIcon,
        getIsLit: () => runtime.rules.lighting.是否在光源范围内,
        getCloneCell: () => runtime.rules.cloning.克隆单元格,
        getDrawPath: (actor) => {
          return getLocalDrawPathForRuntime(runtime, actor);
        },
        getBlendColors: () => runtime.rules.colors.blendColors,
        getSetStroke: () => runtime.rules.canvas.setStroke,
      },
    });
  }
  return localPorts.get(runtime);
}

export function drawLocalDungeon(runtime) {
  return drawDungeonFrame(getLocalDungeonRenderPorts(runtime));
}
