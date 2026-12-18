import { getLocalActorScope, getLocalActor } from './actor-directory.js';
import { hasOtherPlayers, isWorldActor, presentPlayerBodies, statusTypeFor } from './actor-rules.js';
import { processThunderstorm } from '../features/weather/thunderstorm.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';
import { isWorldEnvironmentTarget, worldEnvironmentTargets } from './world-environment-targets.js';
import { getWorldActorLog, getWorldActorNotification } from './world-actor-feedback.js';

const localPorts = new WeakMap();

/** Shared lightning events remain visible to the current physical roster, including a downed
 * spectator. This is feedback only: retained away identities and the engine are not recipients. */
function sharedWeatherFeedback(runtime, callback, args) {
  for (const body of presentPlayerBodies(runtime))
    if (isWorldActor(runtime, body)) callback(runtime, body).call(void 0, ...args);
}

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    Object.defineProperties(world, {
      roomMap: { get: () => runtime.state.world.房间地图 },
      rooms: { get: () => runtime.state.world.房间列表 },
      dungeon: { get: () => runtime.state.world.地牢 },
      dungeonSize: { get: () => runtime.state.world.地牢大小 },
      timers: { get: () => runtime.state.world.所有计时器 },
      currentFloor: { get: () => runtime.state.world.当前层数 },
    });
    const sharedLog = (...args) => sharedWeatherFeedback(runtime, getWorldActorLog, args),
      sharedNotify = (...args) => sharedWeatherFeedback(runtime, getWorldActorNotification, args);

    localPorts.set(runtime, {
      world,
      data: {
        getCopperMaterial: () => runtime.data.材质.铜质,
        getFireColor: () => runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.火焰],
      },
      types: {
        getChallengeStone: () => runtime.types.挑战石碑,
        getStatusEffect: () => runtime.types.状态效果,
        getFireItem: () => runtime.types.火焰物品,
      },
      game: { getRandom: () => runtime.state.game.prng },
      actors: {
        getCandidates: () =>
          hasOtherPlayers(runtime) || runtime.players?.localIsObserver === true
            ? worldEnvironmentTargets(runtime)
            : getLocalActorScope(runtime).actors,
        /** The player the storm gathers over: a random standing one when several share the world. */
        getFocus: (actor) => {
          if (!hasOtherPlayers(runtime)) return runtime.players?.localIsObserver ? null : actor;
          const standing = worldEnvironmentTargets(runtime);
          if (!standing.length) return null;
          // The one-body native composition must consume the same weather RNG as single-player.
          if (standing.length === 1) return standing[0];
          return standing[Math.floor(runtime.state.game.prng.call(void 0) * standing.length)];
        },
        getPets: (actor) =>
          runtime.players?.localIsObserver
            ? [
                ...new Set(
                  worldEnvironmentTargets(runtime).flatMap((body) =>
                    body.activePets.filter((pet) => isWorldActorPetPresent(runtime, body, pet)),
                  ),
                ),
              ]
            : actor.activePets,
      },
      effects: {
        getPlanGridEffects: () => runtime.rules.effects.计划显示格子特效,
      },
      notifications: {
        getAddLog: () =>
          runtime.players?.localIsObserver === true ? sharedLog : runtime.rules.notifications.添加日志,
        getShowNotification: () =>
          runtime.players?.localIsObserver === true ? sharedNotify : runtime.rules.notifications.显示通知,
        notifyPlayer(actor, ...args) {
          if (actor === getLocalActor(runtime)) {
            if (runtime.players?.localIsObserver !== true)
              return runtime.rules.notifications.显示通知.call(void 0, ...args);
          } else if (isWorldActor(runtime, actor) && isWorldActorPresent(runtime, actor)) {
            return getWorldActorNotification(runtime, actor).call(void 0, ...args);
          }
        },
        logPlayer(actor, ...args) {
          if (actor === getLocalActor(runtime)) {
            if (runtime.players?.localIsObserver !== true)
              return runtime.rules.notifications.添加日志.call(void 0, ...args);
          } else if (isWorldActor(runtime, actor) && isWorldActorPresent(runtime, actor)) {
            return getWorldActorLog(runtime, actor).call(void 0, ...args);
          }
        },
      },
      renderer: { getDraw: () => runtime.rules.renderer.绘制 },
      combat: { getDamagePlayer: () => runtime.rules.combat.伤害玩家 },
      actorInventory: {
        destroyItem(actor, itemId, destroyImmediately) {
          if (actor !== getLocalActor(runtime))
            throw new TypeError('Thunderstorm inventory operations only support the current local actor');
          return runtime.rules.inventory.处理销毁物品.call(void 0, itemId, destroyImmediately);
        },
      },
      actorEffects: {
        canAddFireStatus(actor) {
          // Damage can down or retire the victim before the next settlement callback.
          return isWorldEnvironmentTarget(runtime, actor);
        },
        addFireStatus(actor, intensity, duration) {
          if (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor))
            throw new TypeError('Thunderstorm status operations only support the current local actor');
          const StatusEffect = statusTypeFor(runtime, actor);
          return new StatusEffect(
            '火焰',
            runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.火焰],
            runtime.state.render.图标映射.火焰,
            duration,
            null,
            null,
            null,
            intensity,
          );
        },
      },
      placement: {
        getIsPositionAvailable: () => runtime.rules.placement.位置是否可用,
        getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
      },
      platform: { getConsole: () => runtime.platform.console },
    });
  }
  return localPorts.get(runtime);
}

export function processLocalThunderstorm(runtime, actor) {
  const localActor = getLocalActor(runtime);
  if (actor !== localActor) throw new TypeError('Thunderstorm effects only support the current local actor');
  return processThunderstorm(actor, getPorts(runtime));
}
