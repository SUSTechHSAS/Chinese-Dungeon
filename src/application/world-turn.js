import { getLocalRoomChallengePorts } from './room-challenges.js';
import { runWorldTurnCycle } from '../features/world/turn-cycle.js';
import { updatePlayerTurnBars } from '../ui/player/turn-bars.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { isWorldActorDowned } from './world-actors.js';
import { generateWorldMazeMonsters } from './world-special-floor-generation.js';
import { coolWorldActorWeapons } from './world-actor-capabilities.js';
import { withMultiplayerPresentationBatch } from './presentation-batch.js';
import { prepareChargedWandPlants } from './world-actor-charged-plants.js';
import { prepareNativeSeedPlants } from './world-actor-seed-plants.js';
import { advanceWorldActorPets } from './world-actor-pets.js';
import { advanceWorldTorch } from './world-actor-exploration.js';
import { sweepWorldActorFireEffects } from './world-actor-fire-effects.js';
import { sweepWorldCleansing } from './world-actor-cleansing-stone.js';
import { sweepWorldShrines } from './world-actor-shrine.js';
import { sweepWorldActorAltars } from './world-actor-altars.js';
import { markLocalIlluminationStale } from './lighting.js';
import { hasWorldUpgradePhase } from './world-actor-upgrade.js';
import { isWorldTeamFloorBusy, hasWorldTeamFloorReward } from './world-team-floor-transition.js';
import { isWorldTradeBusy, sweepWorldTrades } from './world-party-trade.js';
import { isWorldDialogueBusy } from './world-actor-dialogue.js';
import { hasWorldEnding, isWorldEndingExecutionBusy } from './world-final-ending.js';
import { isWorldEnergyItemBusy } from './world-actor-energy-items.js';
import { isWorldBucketBusy, prepareNativeBucketLiquids } from './world-actor-buckets.js';
import { isWorldFishingNetBusy, prepareNativeFishingNets } from './world-actor-fishing-net.js';
import { isWorldTimeCompassBusy } from './world-actor-time-compass.js';
import { isWorldRecipeScrollBusy } from './world-actor-recipe-scroll.js';
import {
  isWorldSurvivalStoneBusy,
  shouldTickWorldSurvivalSource,
  shouldTickWorldSurvivalMonster,
  advanceWorldSurvivalStoneRoom,
} from './world-survival-stone.js';

const localPorts = new WeakMap();

/** Compatibility assembly for the single local turn that currently advances the shared world. */
export function getLocalWorldTurnPorts(runtime) {
  if (!localPorts.has(runtime)) {
    let lightingWasLimited = false;
    const generateNativeMazeMonsters = (quantity) => {
      if (
        runtime.disposed ||
        runtime.state.network?.联机模式 ||
        runtime.players?.localIsObserver !== true ||
        !runtime.nativeHost ||
        runtime.nativeHost.closed
      )
        return false;
      const body = runtime.players
        .list()
        .find((candidate) => isWorldActor(runtime, candidate) && isWorldActorPresent(runtime, candidate) && candidate.attributes?.当前生命值 > 0);
      return body ? generateWorldMazeMonsters(runtime, body, quantity) : false;
    };
    localPorts.set(runtime, {
      get localIsObserver() {
        return runtime.players?.localIsObserver === true;
      },
      get network() {
        return runtime.state.network;
      },
      get world() {
        return runtime.state.world;
      },
      get rules() {
        return runtime.rules;
      },
      get generateMazeMonsters() {
        // An empty or retired observer Host must not fall through to local generation.
        return runtime.players?.localIsObserver === true ? generateNativeMazeMonsters : null;
      },
      get settings() {
        return runtime.state.game.自定义全局设置;
      },
      get types() {
        return runtime.types;
      },
      get data() {
        return runtime.data;
      },
      updateTurnBars: (actor) =>
        updatePlayerTurnBars(actor, { getDocument: () => runtime.platform.document }),
      getRoomChallengePorts: () => getLocalRoomChallengePorts(runtime),
      getRandom: () => runtime.state.game.prng,
      invalidateLighting: (phase) => {
        markLocalIlluminationStale(runtime);
        const actor = getLocalActor(runtime),
          world = runtime.state.world;
        const room = world.房间列表[world.房间地图[actor.position.y]?.[actor.position.x]];
        const limited =
          world.当前天气效果.includes('深夜') ||
          room?.类型 === '黑暗房间' ||
          actor.statuses.some((status) => status.类型 === '失明');
        if (phase === 'before') lightingWasLimited = limited;
        else if (phase === 'after') {
          const redraw = lightingWasLimited || limited;
          lightingWasLimited = false;
          // A stationary automatic-turn scene has no animation to request its next paint.
          if (redraw) runtime.rules.renderer.绘制.call(void 0);
        }
      },
      preparePlants: () => {
        prepareChargedWandPlants(runtime);
        prepareNativeSeedPlants(runtime);
      },
      shouldTickTimer: (timer) => shouldTickWorldSurvivalSource(runtime, timer),
      shouldTickMonster: (monster) => shouldTickWorldSurvivalMonster(runtime, monster),
      advanceNativeSurvivalRoom: (room) => advanceWorldSurvivalStoneRoom(runtime, room),
      coolWeaponsOf: (other) => coolWorldActorWeapons(runtime, other),
      advancePetsOf: (other, phase) => advanceWorldActorPets(runtime, other, phase),
      advanceTorch: (local, item) => advanceWorldTorch(runtime, local, item),
      canTickPlayerStatuses: (other) =>
        !isWorldActor(runtime, other) || !isWorldActorDowned(runtime, other),
      prepareOwnedEffects: () => {
        prepareNativeBucketLiquids(runtime, { allFloors: false });
        prepareNativeFishingNets(runtime);
        sweepWorldCleansing(runtime);
        sweepWorldShrines(runtime);
        sweepWorldActorAltars(runtime);
        sweepWorldActorFireEffects(runtime);
      },
      otherPlayers: () => {
        const local = getLocalActor(runtime);
        return runtime.players ? runtime.players.list().filter((actor) => actor !== local && isWorldActorPresent(runtime, actor)) : [];
      },
    });
  }
  return localPorts.get(runtime);
}

export function runLocalWorldTurn(runtime) {
  if (runtime.players?.localIsObserver === true &&
    !runtime.players.list().some((actor) => isWorldActorPresent(runtime, actor))) return false;
  if (
    isWorldEnergyItemBusy(runtime) ||
    isWorldBucketBusy(runtime) ||
    isWorldFishingNetBusy(runtime) ||
    isWorldTimeCompassBusy(runtime) ||
    isWorldRecipeScrollBusy(runtime) ||
    isWorldSurvivalStoneBusy(runtime)
  )
    return false;
  if (hasWorldEnding(runtime) || isWorldEndingExecutionBusy(runtime)) return false;
  if (isWorldTradeBusy(runtime) || isWorldDialogueBusy(runtime)) return false;
  sweepWorldTrades(runtime);
  if (hasWorldUpgradePhase(runtime) || isWorldTeamFloorBusy(runtime) || hasWorldTeamFloorReward(runtime))
    return false;
  const actor = getLocalActor(runtime);
  return withMultiplayerPresentationBatch(runtime, () => {
    try {
      return runWorldTurnCycle(actor, getLocalWorldTurnPorts(runtime));
    } catch (error) {
      markLocalIlluminationStale(runtime);
      throw error;
    } finally {
      sweepWorldTrades(runtime);
    }
  });
}
