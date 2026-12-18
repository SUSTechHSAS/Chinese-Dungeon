import { bindLocalTutorialEntry } from './tutorial-session.js';
import { bindLocalFloorTransition } from './floor-transition.js';
import { respawnPlayer } from '../features/player/actor-respawn.js';
import { createActorRespawnEffects, resolveRespawnCapabilityProvider } from './player-respawn-selectors.js';
import { getDeathOverlayElement } from '../ui/player/death-panels.js';
import { getLocalActor } from './actor-directory.js';
import { hasNativePlayerAuthority } from './network-player-lifecycle.js';

const localAdapters = new WeakMap();

function localRespawnPorts(runtime) {
  const world = {};
  for (const [name, domain, key] of [
    ['weather', 'world', '当前天气效果'],
    ['phase', 'game', '游戏状态'],
    ['roomMap', 'world', '房间地图'],
    ['rooms', 'world', '房间列表'],
    ['cells', 'world', '地牢'],
    ['size', 'world', '地牢大小'],
    ['floor', 'world', '当前层数'],
    ['monsters', 'world', '所有怪物'],
    ['generator', 'world', '地牢生成方式'],
    ['layers', 'world', '所有地牢层'],
    ['timers', 'world', '所有计时器'],
    ['isTutorial', 'game', '是否为教程层'],
    ['survivalActive', 'game', '生存挑战激活'],
  ])
    Object.defineProperty(world, name, {
      get: () => runtime.state[domain][key],
      set: (value) => {
        runtime.state[domain][key] = value;
      },
    });
  return {
    world,
    data: {
      get initialHealth() {
        return runtime.state.game.自定义全局设置.初始生命值;
      },
      get initialEnergy() {
        return runtime.state.game.自定义全局设置.初始能量值;
      },
      get randomCaveRespawn() {
        return runtime.state.game.自定义游戏设置.洞穴随机重生;
      },
      get cellTypes() {
        return runtime.data.单元格类型;
      },
    },
    types: {
      get challengeStone() {
        return runtime.types.挑战石碑;
      },
      get throneGuardian() {
        return runtime.types.王座守护者;
      },
    },
    // These callbacks select only the local legacy implementation, never a remote actor.
    effects: {
      getRefreshEerieRoom: () => runtime.rules.weather.处理诡魅房间刷新,
      getNotify: () => runtime.rules.notifications.显示通知,
      getFailChallenge: () => runtime.rules.challenges.处理挑战失败,
      sendRespawn: (actor) => {
        if (
          runtime.state.network.联机模式 &&
          typeof runtime.state.network.socket !== 'undefined' &&
          runtime.state.network.socket.connected
        ) {
          const sender = runtime.session;
          Reflect.apply(sender.send, sender, ['playerRespawn', { x: actor.position.x, y: actor.position.y }]);
        }
      },
      getRestoreChallengeArea: () => runtime.rules.rooms.恢复挑战区域,
      getGrantRewards: (_actor, stone) => stone.发放奖励,
      getUpdateVictory: (actor) => {
        const update = runtime.rules.victory.更新胜利条件显示;
        return (...args) => Reflect.apply(update, undefined, [actor, ...args]);
      },
      getRemoveStatus: (_actor, status) => status.移除状态,
      getUnequipScroll: (_actor, scroll) => scroll.卸下,
      getApplyPermanentBuffs: () => runtime.rules.playerBuffs.应用永久Buffs,
      getAvailablePosition: () => runtime.rules.placement.位置是否可用,
      getRandom: () => runtime.state.game.prng,
      getGridPath: () => runtime.rules.pathfinding.广度优先搜索路径,
      getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
      getSwitchFloor: (actor) => bindLocalFloorTransition(runtime, actor),
      getEnterTutorial: (actor) => bindLocalTutorialEntry(runtime, actor),
      getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
      getUpdateInterface: () => runtime.rules.canvas.更新界面状态,
      getUpdateIndicators: () => runtime.rules.indicators.更新物体指示器,
      getUpdateViewport: () => runtime.rules.camera.更新视口,
      getDrawMinimap: () => runtime.rules.minimap.绘制小地图,
      getUpdateLighting: () => runtime.rules.lighting.更新光源地图,
      getDeathOverlay: () => getDeathOverlayElement(runtime.platform.document),
      getRemoveOverlay: (_actor, overlay) => overlay.remove,
      setDeathScreenShown: (_actor, value) => {
        runtime.state.ui.死亡界面已显示 = value;
      },
    },
  };
}

export function respawnLocalPlayer(runtime, keepItems) {
  if (hasNativePlayerAuthority(runtime)) return false;
  if (!localAdapters.has(runtime)) localAdapters.set(runtime, localRespawnPorts(runtime));
  return respawnPlayer(getLocalActor(runtime), keepItems, localAdapters.get(runtime));
}

/**
 * Run respawn for an explicit actor. Local compatibility remains here; every non-local actor
 * must have an owner-matched provider and is never redirected to the local runtime state.
 */
export function respawnActor(runtime, actor, keepItems) {
  if (actor == null) throw new TypeError('Respawn operation requires an explicit actor');
  const local = getLocalActor(runtime);
  if (actor === local) return respawnLocalPlayer(runtime, keepItems);
  const provider = resolveRespawnCapabilityProvider(runtime, actor, local);
  if (!provider) {
    runtime.platform?.console?.warn?.(`重生操作拒绝未装配的 actor capability: ${String(actor?.id)}`);
    return false;
  }
  try {
    return createActorRespawnEffects(actor, provider).respawn(keepItems);
  } catch (error) {
    runtime.platform?.console?.warn?.(`重生操作拒绝 actor capability: ${String(error?.message || error)}`);
    return false;
  }
}

export const runActorRespawn = respawnActor;
