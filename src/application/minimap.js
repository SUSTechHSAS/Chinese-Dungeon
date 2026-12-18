import { drawRuntimeMinimap } from '../features/rendering/minimap.js';
import { getMinimapCanvasElement } from '../ui/rendering/minimap-canvas.js';
import { getLocalActor } from './actor-directory.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';
import { viewedRooms } from '../rendering/cell-visibility.js';
import { livePings } from '../features/network/party.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import { PLAYER_EXPLORATION_CAPABILITY } from '../features/network/player-exploration.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    game: {
      get minimapSize() {
        return runtime.state.game.游戏设置.小地图大小;
      },
      get mode() {
        return runtime.state.game.游戏状态;
      },
      get lastDeath() {
        return runtime.state.game.上次死亡地点;
      },
    },
    world: {
      get dungeon() {
        return runtime.state.world.地牢;
      },
      get dungeonSize() {
        return runtime.state.world.地牢大小;
      },
      get currentWeather() {
        return runtime.state.world.当前天气效果;
      },
      get generationMode() {
        return runtime.state.world.地牢生成方式;
      },
      get revealedCaveCells() {
        return runtime.state.world.已揭示洞穴格子;
      },
      get visitedRooms() {
        return viewedRooms(getLocalActor(runtime));
      },
      get roomMap() {
        return runtime.state.world.房间地图;
      },
      get rooms() {
        return runtime.state.world.房间列表;
      },
      get lockedRooms() {
        return runtime.state.world.上锁房间列表;
      },
      get teleportPoints() {
        return runtime.state.world.传送点列表;
      },
      get currentFloor() {
        return runtime.state.world.当前层数;
      },
    },
    render: {
      isVisible: (x, y) => isLocalDungeonCellVisible(runtime, x, y),
      // The live context itself: a Proxy here bound a new function on every canvas call, about
      // 10k strokeRect calls per turn on a 100x100 floor.
      get minimapContext() {
        return runtime.state.render.小地图Ctx;
      },
      get copyOnWriteTerrain() {
        return runtime.state.network?.联机模式 === true &&
          runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true &&
          runtime.session.hasCapability(PLAYER_EXPLORATION_CAPABILITY);
      },
      get mapMarkers() {
        return runtime.state.render.地图标记;
      },
      // Online party (protocol v2): teammates from the roster and live pings.
      get partyPlayers() {
        return runtime.state.network?.联机模式 === true && runtime.session?.protocol?.enabled === true
          ? (runtime.state.network.其他玩家列表 ?? [])
          : [];
      },
      get partyPings() {
        return runtime.session?.protocol?.enabled === true
          ? livePings(runtime.party?.pings, runtime.platform.now())
          : [];
      },
      get cameraDisplaySize() {
        return runtime.state.render.相机显示边长;
      },
      get icons() {
        return runtime.state.render.图标映射;
      },
    },
    data: {
      get corridorCellType() {
        return runtime.data.单元格类型.走廊;
      },
      get colors() {
        return runtime.data.颜色表;
      },
    },
    types: {
      get guardPlant() {
        return runtime.types.护卫植物;
      },
      get rangedPlant() {
        return runtime.types.远射植物;
      },
      get flag() {
        return runtime.types.旗帜;
      },
    },
    ui: {
      getMinimapCanvas: () => getMinimapCanvasElement(runtime.platform.document),
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function drawMinimapForActor(runtime, actor) {
  const localActor = getLocalActor(runtime);
  if (actor !== localActor) throw new TypeError('Minimap rendering requires this runtime local actor');
  return drawRuntimeMinimap(actor, getPorts(runtime));
}

export function drawLocalMinimap(runtime) {
  return drawMinimapForActor(runtime, getLocalActor(runtime));
}
