import { getLocalWorldMapContext } from './world-map-context.js';
import { drawWorldMap } from '../rendering/world-map.js';
import { drawNetworkWorldMap } from '../rendering/world-map-network.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import { PLAYER_EXPLORATION_CAPABILITY } from '../features/network/player-exploration.js';
import { getIconAppearanceRevision } from './icons.js';
import { viewedRooms } from '../rendering/cell-visibility.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';

const localPorts = new WeakMap();
const networkMaps = new WeakMap();

/** A local observer adapter, not ownership adoption or a remote rendering protocol. */
export function getLocalWorldMapRenderPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(
      runtime,
      Object.create(getLocalWorldMapContext(runtime), {
        canvas: { get: () => runtime.view.大地图画布 },
        info: { get: () => runtime.view.大地图信息 },
        rootElement: { get: () => runtime.platform.document.documentElement },
        data: { get: () => runtime.data },
        types: { get: () => runtime.types },
        icons: { get: () => runtime.state.render.图标映射 },
        terminal: { get: () => runtime.state.game.命令行模式开启 },
        viewedRooms: { get: () => viewedRooms(getLocalWorldMapContext(runtime).actor) },
        isMarkerVisible: {
          // Static map previews have no live observer or light map.
          value: runtime.players?.local
            ? (x, y) => runtime.state.render.大地图状态.当前查看楼层 !== runtime.state.world.当前层数 ||
              isLocalDungeonCellVisible(runtime, x, y)
            : undefined,
        },
        partyPlayers: {
          get: () =>
            runtime.state.network?.联机模式 === true && runtime.session?.protocol?.enabled === true
              ? (runtime.state.network.其他玩家列表 ?? [])
              : [],
        },
        devicePixelRatio: { get: () => runtime.platform.window.devicePixelRatio },
        effects: {
          value: {
            getComputedStyle: () => runtime.platform.getComputedStyle,
            getDrawIcon: () => runtime.rules.icons.drawIcon,
          },
        },
      }),
    );
  return localPorts.get(runtime);
}

export function drawLocalWorldMap(runtime) {
  const ports = getLocalWorldMapRenderPorts(runtime);
  if (
    !runtime.headless &&
    runtime.state.network?.联机模式 === true &&
    runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) &&
    runtime.session.hasCapability(PLAYER_EXPLORATION_CAPABILITY)
  ) {
    const canvas = ports.canvas;
    let cache = networkMaps.get(runtime);
    if (!cache || cache.canvas !== canvas || cache.view !== ports.state) {
      cache = { canvas, view: ports.state };
      networkMaps.set(runtime, cache);
    }
    const document = runtime.platform.document;
    const settings = runtime.state.game.游戏设置;
    return drawNetworkWorldMap(ports, cache, () => document.createElement('canvas'), [
      document.fonts?.status,
      settings?.文本模式,
      settings?.emoji风格,
      settings?.emojiCDN是否可用,
      getIconAppearanceRevision(runtime),
      ports.world.当前天气效果,
      ports.actor.statuses?.some((effect) => effect.类型 === '失明'),
      ports.actor.attributes?.透视,
    ]);
  }
  networkMaps.delete(runtime);
  return drawWorldMap(ports);
}
