import { getLocalPlayerFieldSetter } from './player-context.js';
import { getLocalMercenaryTravelPorts } from './player-mercenary-travel.js';
import { getLocalActor } from './actor-directory.js';
import { bringTeamAlong, teamReadyForStairs } from './team-floors.js';
import { isWorldActor } from './actor-rules.js';
import { showPartyUpgrade } from './world-actor-upgrade.js';

const cache = new WeakMap();

/**
 * Bind the legacy floor entry to the actor selected by the caller. The world transition
 * remains local-only until a separately registered remote capability exists.
 */
export function bindLocalFloorTransition(runtime, actor = getLocalActor(runtime)) {
  const local = getLocalActor(runtime);
  if (actor !== local) return null;
  return (...args) => Reflect.apply(runtime.rules.floors.切换楼层, undefined, args);
}

/** Local orchestration only: callbacks, generation and session requests are not remote actor authority. */
export function getLocalFloorTransitionPorts(runtime) {
  if (!cache.has(runtime))
    cache.set(runtime, {
      actor: getLocalActor(runtime),
      mercenary: getLocalMercenaryTravelPorts(runtime),
      get world() {
        return runtime.state.world;
      },
      get game() {
        return runtime.state.game;
      },
      get network() {
        return runtime.state.network;
      },
      get document() {
        return runtime.platform.document;
      },
      get data() {
        return runtime.data;
      },
      get types() {
        return runtime.types;
      },
      get session() {
        return runtime.session;
      },
      get console() {
        return runtime.platform.console;
      },
      // Several players: stairs wait for the whole team, and every change brings the team along.
      team: {
        readyForStairs: (floor) => teamReadyForStairs(runtime, floor),
        arrive: () => bringTeamAlong(runtime),
      },
      effects: {
        getLog: () => runtime.rules.notifications.添加日志,
        getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
        getUpdateInventory: () => runtime.rules.inventory.更新背包显示,
        getUpdateEquipment: () => runtime.rules.equipment.更新装备显示,
        getNotify: () => runtime.rules.notifications.显示通知,
        getSchedule: () => runtime.platform.setTimeout,
        getFindPlacement: () => runtime.rules.generation.寻找可放置位置,
        getUpdateIndicators: () => runtime.rules.indicators.更新物体指示器,
        getPositionAvailable: () => runtime.rules.placement.位置是否可用,
        getClone: () => runtime.rules.cloning.deepClone,
        getInitializeRandom: () => runtime.rules.random.初始化随机数生成器,
        getRandom: () => runtime.state.game.prng,
        getGenerateWeather: () => runtime.rules.weather.生成天气效果,
        getDraw: () => runtime.rules.renderer.绘制,
        getUpdateViewport: () => runtime.rules.camera.更新视口,
        getDrawMinimap: () => runtime.rules.minimap.绘制小地图,
        getUpdateInterface: () => runtime.rules.canvas.更新界面状态,
        getUpdateFov: () => runtime.rules.turns.更新洞穴视野,
        getMovePlayer: () => runtime.rules.movement.移动玩家,
        getGenerateDungeon: () => runtime.rules.generation.生成地牢,
        getShowUpgrade: () =>
          runtime.players?.list().some((actor) => isWorldActor(runtime, actor))
            ? () => showPartyUpgrade(runtime)
            : runtime.rules.turns.显示升级界面,
        getSetSpawnPosition: () => getLocalPlayerFieldSetter(runtime, 'spawnPosition'),
        getSpecialGenerator: (_actor, name) => runtime.rules.specialLevels[name],
      },
    });
  return cache.get(runtime);
}
