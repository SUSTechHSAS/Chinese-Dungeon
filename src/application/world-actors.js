import { createPlayerContext, createPlayerState } from '../features/player/context.js';
import { announceActorDeath } from '../features/player/actor-death.js';
import { recordActorAudioWithRuntime } from './audio-feedback.js';
import { getWorldGameEventForRuntime } from './game-events.js';
import { getWorldActorLog, getWorldActorNotification } from './world-actor-feedback.js';
import { normalizeProfession } from '../features/network/game-setup.js';
import {
  applyWorldActorProfession,
  adoptWorldActorProfession,
  retireWorldActorProfession,
} from './world-actor-professions.js';
import {
  beginWorldUpgrade,
  finishWorldUpgrade,
  getWorldUpgrade,
  retireWorldUpgradeActor,
  isWorldUpgradeBusy,
} from './world-actor-upgrade.js';
import {
  retireActorStatusEffect,
  getStatusContext,
  detachRetiredActorBodyStatus,
} from '../features/player/actor-status-effect.js';
import { removeArmorCharge } from '../features/player/armor-charge.js';
import { countActorIceSteps, getActorMovementSteps, limitStrideToBoard } from '../features/player/actor-movement.js';
import { advanceMovement } from '../features/player/actor-movement-steps.js';
import { createWorldActorMovementEffects } from './world-actor-movement-effects.js';
import { enterWorldActorSpecialRoom } from './special-room-entry.js';
import { refreshWorldActorEerieRooms } from './world-actor-eerie-weather.js';
import { ensureActorDirectory, getLocalActor } from './actor-directory.js';
import {
  createActorDamageCapabilityProvider,
  createDamageEffectSelectors,
  registerDamageCapabilityProvider,
} from './player-damage-selectors.js';
import { registerWorldActorCapabilities } from './world-actor-capabilities.js';
import {
  hasWorldTeamRecovery,
  isWorldTeamRecoveryBusy,
  settleWorldTeamRecovery,
  requestWorldTeamRecovery,
} from './world-team-recovery.js';
import { registerWorldActorRespawn } from './world-actor-respawn.js';
import { isWorldTeamFloorBusy, hasWorldTeamFloorReward } from './world-team-floor-transition.js';
import { hasWorldUpgradePhase } from './world-actor-upgrade.js';
import {
  isWorldTradeBusy,
  hasWorldActorTrade,
  cancelWorldActorTrade,
  offerWorldTrade,
  respondWorldTrade,
  peekWorldTrade,
} from './world-party-trade.js';
import { forgetActorRules, isWorldActor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { requestWorldActorRescue } from './world-actor-rescue.js';
import { departWorldActorRoomChallenge } from './room-challenges.js';
import { clearMonsterTargetsForActor } from './monster-target-lifecycle.js';
import { createWorldActorMobilityTraversal } from './world-actor-mobility-traversal.js';
import { cancelWorldActorGrapple } from './world-actor-grapple.js';
import { cancelWorldActorWeaponBurst } from './world-actor-weapons.js';
import { cancelWorldActorSniper } from './world-actor-sniper.js';
import { cancelWorldTrackingWind } from './world-actor-tracking-wind.js';
import { cancelChargedWandPlants } from './world-actor-charged-plants.js';
import { cancelSkeletonMinions } from './world-actor-minions.js';
import { cancelWorldActorPets } from './world-actor-pets.js';
import {
  getWorldActorPetInteraction,
  confirmWorldActorPetInteraction,
} from './world-actor-pet-interactions.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';
import { cancelWorldActorScrolls } from './world-actor-scrolls.js';
import {
  confirmWorldActorScrollInteraction,
  getWorldActorScrollInteraction,
  useWorldActorTranslocation,
} from './world-actor-scroll-interactions.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { nativeFeeNpcKind, settleWorldActorFeeNpc } from './world-actor-fee-npc.js';
import { itemDomainsFor } from './actor-rules.js';
import { listPublicWorldPets } from './world-pet-presence.js';
import { saveHostCheckpoint, restoreHostCheckpoint } from './host-checkpoint.js';
import {
  interactWorldEnding,
  confirmWorldEndingContinuation,
  invalidateWorldEndingActor,
  recordWorldHardcoreDeath,
  hasWorldEnding,
  isWorldEndingExecutionBusy,
} from './world-final-ending.js';
import { cancelWorldExploration } from './world-actor-exploration-lifetime.js';
import { publicWorldPlayerLight } from './world-player-light.js';
import { initializeWorldActorBirthExploration } from './world-actor-birth-exploration.js';
import { initializeWorldActorCustomMap } from './world-actor-custom-map.js';
import { digWorldActorWall } from './world-actor-digging.js';
import { markLocalIlluminationStale } from './lighting.js';
import { sortWorldActorInventory, switchWorldActorEquipmentPage } from './world-actor-inventory.js';
import {
  viewWorldActorFusion,
  performWorldActorFusion,
  retireWorldActorFusion,
  recoverWorldActorFusion,
  isWorldActorFusionBusy,
} from './world-actor-fusion.js';
import {
  beginWorldActorShop,
  getWorldActorShopInteraction,
  settleWorldActorShop,
  closeWorldActorShop,
  cancelWorldActorShop,
  isWorldActorShopBusy,
} from './world-actor-shop.js';
import {
  beginWorldActorWarpGate,
  cancelWorldActorWarpGate,
  getWorldActorWarpGateInteraction,
  confirmWorldActorWarpGate,
} from './world-actor-warp-gate.js';
import { interactWorldPortal, cancelWorldActorPortal } from './item-portal.js';
import { cancelWorldActorTeleportPoint } from './world-teleport-points.js';
import { cancelWorldActorFireEffects } from './world-actor-fire-effects.js';
import { isWorldBombBusy } from './world-actor-bombs.js';
import { isWorldConsumableBusy } from './world-actor-consumables.js';
import { isWorldSeedBusy, reclaimActorSeedPlant } from './world-actor-seeds.js';
import { isWorldEnergyItemBusy } from './world-actor-energy-items.js';
import { isWorldBucketBusy } from './world-actor-buckets.js';
import { isWorldFishingNetBusy } from './world-actor-fishing-net.js';
import { isWorldTimeCompassBusy } from './world-actor-time-compass.js';
import { isWorldRecipeScrollBusy } from './world-actor-recipe-scroll.js';
import {
  beginWorldActorCleansing,
  getWorldActorCleansingInteraction,
  settleWorldActorCleansing,
  cancelWorldActorCleansing,
  isWorldCleansingBusy,
} from './world-actor-cleansing-stone.js';
import {
  beginWorldActorShrine,
  getWorldActorShrineInteraction,
  settleWorldActorShrine,
  cancelWorldActorShrine,
  isWorldShrineBusy,
  isNativeShrine,
} from './world-actor-shrine.js';
import {
  beginWorldActorAltar,
  getWorldActorAltarInteraction,
  settleWorldActorAltar,
  cancelWorldActorAltar,
  hasWorldActorAltar,
  isWorldAltarBusy,
  isNativeAltar,
  isSpentAltar,
  retireWorldActorAltarRecovery,
} from './world-actor-altars.js';
import {
  isNativeSpringWater,
  useWorldActorSpringWater,
  isWorldSpringWaterBusy,
  retireWorldActorSpringWaterRecovery,
} from './world-actor-spring-water.js';
import { cancelNativeSeedPlants } from './world-actor-seed-plants.js';
import {
  beginWorldActorRepair,
  getWorldActorRepairInteraction,
  settleWorldActorRepair,
  closeWorldActorRepair,
  cancelWorldActorRepair,
  isWorldActorRepairBusy,
} from './world-actor-repair.js';
import {
  beginWorldActorWish,
  getWorldActorWishInteraction,
  settleWorldActorWish,
  closeWorldActorWish,
  cancelWorldActorWish,
  isWorldActorWishBusy,
} from './world-actor-wishing-well.js';
import { isWorldSwitchBusy, toggleWorldActorSwitch } from './world-actor-switches.js';
import {
  cancelWorldActorDialogue,
  getWorldActorDialogueInteraction,
  hasWorldActorDialogue,
  isNativeDialogueNpc,
  isWorldDialogueBusy,
  settleWorldActorDialogue,
} from './world-actor-dialogue.js';
import {
  cancelActorObstaclePlacement,
  getActorObstaclePlacement,
  closeActorObstaclePlacement,
  placeActorObstacle,
  reclaimActorObstacle,
  isWorldObstacleBusy,
} from './world-actor-obstacles.js';
import {
  attackWithActorWeapons,
  dropActorItem,
  equipActorItem,
  findActorItem,
  giveActorItem,
  pickupActorItem,
  unequipActorItem,
  useActorItem,
  useActorSniper,
} from './world-actor-items.js';
import { worldShopKind } from './world-actor-shop.js';
import { isNativeRepairStation } from './world-actor-repair.js';
import { isNativeWishingWell } from './world-actor-wishing-well.js';
import { strikeWorldActorAltar } from './world-actor-altars.js';
import { isNativePlacedObstacle } from './world-actor-obstacles.js';
import { interactWorldActor, isWorldActorInteractionBusy } from './world-actor-interaction.js';
import { isWorldDoorInteractionBusy } from './world-actor-door-interaction.js';
import { isWorldObsidianBusy } from './world-actor-obsidian.js';
import { nativeWorldFenceKind, interactWorldActorFence } from './world-actor-fences.js';
import {
  beginWorldSurvivalStone,
  settleWorldSurvivalStone,
  getWorldSurvivalStoneInteraction,
  hasWorldSurvivalStoneConfirm,
  hasWorldSurvivalStonePending,
  isWorldSurvivalStoneBusy,
  isNativeSurvivalStone,
  retireWorldSurvivalStoneForActor,
  finishWorldSurvivalStoneForActor,
} from './world-survival-stone.js';

/**
 * Extra player bodies in this runtime's world, for whatever runs the rules for several players (a
 * server, or a host). Each one is a real actor in the directory: monsters choose it as a target by
 * the same rule as the local player (features/monsters/targeting.js) and the damage rules settle
 * hits on it through its own combat provider. It has no screen: the local player's UI callbacks
 * (equipment refresh, death panel, viewport) are no-ops for it, and dropping to 0 health marks it
 * 倒地 and emits `actor:down` instead of ending the game. It has its own backpack, status effects
 * and landing (application/world-actor-capabilities.js): what it steps on settles on it.
 */
const added = new WeakMap(); // runtime -> Map(id -> { actor, state })
const clearing = new WeakMap();
const movingActors = new WeakMap();
class MissingMovementEquipment {}
const isWorldNativeInteractionBusy = (runtime) =>
  isWorldSurvivalStoneBusy(runtime) ||
  isWorldActorInteractionBusy(runtime) ||
  isWorldDoorInteractionBusy(runtime) ||
  isWorldObsidianBusy(runtime) ||
  isWorldEnergyItemBusy(runtime) ||
  isWorldBucketBusy(runtime) ||
  isWorldFishingNetBusy(runtime) ||
  isWorldTimeCompassBusy(runtime) ||
  isWorldRecipeScrollBusy(runtime) ||
  isWorldAltarBusy(runtime) ||
  isWorldSpringWaterBusy(runtime) ||
  isWorldDialogueBusy(runtime) ||
  isWorldTradeBusy(runtime) ||
  isWorldTeamFloorBusy(runtime);

export function addWorldActor(runtime, id, { x, y, health = null, profession = null } = {}) {
  if (runtime.disposed) return false;
  if (hasWorldEnding(runtime) || isWorldEndingExecutionBusy(runtime)) return false;
  const cohort = runtime.players?.list().filter((actor) => isWorldActor(runtime, actor)) ?? [];
  if (
    hasWorldTeamRecovery(runtime) ||
    (cohort.length > 0 &&
      cohort.length === runtime.players.list().length &&
      cohort.every((actor) => isWorldActorDowned(runtime, actor)))
  )
    return false;
  if (hasWorldUpgradePhase(runtime) || hasWorldTeamFloorReward(runtime)) return false;
  if (isWorldCleansingBusy(runtime) || isWorldShrineBusy(runtime) || isWorldNativeInteractionBusy(runtime))
    return false;
  if (clearing.has(runtime)) throw new Error('World actors are being reset');
  if (!Number.isInteger(x) || !Number.isInteger(y)) throw new TypeError('World actor needs a cell');
  const state = createPlayerState();
  state.profession = normalizeProfession(profession);
  state.position = { x, y };
  if (Number.isFinite(health)) state.attributes.当前生命值 = health;
  try {
    const actor = registerWorldActor(runtime, id, state, { applyProfession: true });
    initializeWorldActorCustomMap(runtime, actor);
    // Full profession effects copy initial attributes, as the original rule does. Preserve
    // the existing explicit-health API override after that copy, including legacy callers.
    if (Number.isFinite(health)) actor.attributes.当前生命值 = health;
    initializeWorldActorBirthExploration(runtime, actor);
    return actor;
  } catch (error) {
    // A failing birth must not leave a body/partial starter behind. Never remove an existing
    // actor that caused a duplicate-ID registration failure.
    if (added.get(runtime)?.get(id)?.state === state) removeWorldActor(runtime, id);
    throw error;
  }
}

function registerWorldActor(runtime, id, state, { applyProfession = false } = {}) {
  if (runtime.disposed) throw new Error('Cannot register an actor on a disposed runtime');
  const directory = ensureActorDirectory(runtime);
  const local = getLocalActor(runtime);
  const actor = createPlayerContext(id, state);
  directory.add(actor);
  const selectors = createDamageEffectSelectors(runtime, local);
  const provider = createActorDamageCapabilityProvider(actor, {
    ...selectors,
    getLog: () => getWorldActorLog(runtime, actor),
    getNotify: () => getWorldActorNotification(runtime, actor),
    getDeath: (selected) => (source) => {
      if (selected.attributes.当前生命值 > 0 || state.downed) return;
      settleWorldActorDeath(runtime, selected, state, source);
    },
  });
  registerDamageCapabilityProvider(runtime, actor, provider);
  registerWorldActorCapabilities(runtime, actor, { canHealOwner: () => state.downed !== true });
  if (!added.has(runtime)) added.set(runtime, new Map());
  added.get(runtime).set(id, { actor, state });
  registerWorldActorRespawn(runtime, actor, {
    request: (selected) => requestWorldTeamRecovery(runtime, selected),
  });
  if (applyProfession)
    applyWorldActorProfession(runtime, actor, { giveItems: !runtime.state.game.联机自制地图 });
  else adoptWorldActorProfession(runtime, actor);
  return actor;
}

/** Cancel only this body's pending actions and temporary effects, not its retained item graph. */
function cleanupWorldActorDownedBody(runtime, actor, current) {
  const errors = [];
  const cleanup = (run) => {
    if (!current()) return;
    try {
      run();
    } catch (error) {
      errors.push(error);
    }
  };
  for (const cancel of [cancelWorldActorGrapple, cancelWorldActorPortal, cancelWorldActorTeleportPoint])
    cleanup(() => cancel(runtime, actor));
  cleanup(() => recoverWorldActorFusion(runtime, actor));
  cleanup(() => retireWorldActorAltarRecovery(runtime, actor));
  cleanup(() => retireWorldActorSpringWaterRecovery(runtime, actor));
  for (const item of new Set([...actor.inventory.values(), ...actor.equipment.values()]))
    if (item) cleanup(() => cancelWorldActorWeaponBurst(item));
  if (current()) actor.itemTargetHandler = null;
  if (current()) {
    actor.isGrappling = false;
    actor.grappleTimer = null;
    actor.isTeleporting = false;
    actor.isPlacingObstacle = false;
    actor.playerAnimation.正在动画 = false;
    actor.playerAnimation.视觉X = actor.playerAnimation.目标逻辑X = actor.position.x;
    actor.playerAnimation.视觉Y = actor.playerAnimation.目标逻辑Y = actor.position.y;
    actor.attributes.允许移动 = 0;
  }
  // The original recovery removes each status through its native source before retiring it:
  // potion/armor grants must be reversed, and the native status-container lineage must survive.
  for (const status of [...actor.statuses])
    cleanup(() => {
      const context = getStatusContext(status);
      if (context?.actor !== actor || context.authoritative || status.关联怪物 != null)
        throw Object.assign(new Error('Downed body status belongs to another actor'), {
          code: 'DOWN_STATUS_OWNER_CHANGED',
        });
      try {
        Reflect.apply(status.移除状态, status, []);
      } finally {
        // A stone-hidden source can suspend normal removal. The charge's original actor/amount
        // receipt still owns its undo; retiring it directly would strand its temporary bonus.
        removeArmorCharge(status, actor);
        if (actor.statuses.includes(status)) detachRetiredActorBodyStatus(actor, status);
        retireActorStatusEffect(status);
      }
    });
  if (current()) {
    actor.attributes.允许移动 = 0;
    actor.isGrappling = false;
    actor.grappleTimer = null;
    actor.isTeleporting = false;
    actor.isPlacingObstacle = false;
    actor.itemTargetHandler = null;
    actor.playerAnimation.正在动画 = false;
    actor.playerAnimation.视觉X = actor.playerAnimation.目标逻辑X = actor.position.x;
    actor.playerAnimation.视觉Y = actor.playerAnimation.目标逻辑Y = actor.position.y;
  }
  if (errors.length) throw errors[0];
}

/** Native down/recovery owns the input lock; the original death announcements still own events. */
function settleWorldActorDeath(runtime, actor, state, source) {
  if (state.downed || !isWorldActor(runtime, actor)) return false;
  const root = runtime.state,
    world = root.world,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    directory = runtime.players;
  const current = () =>
    !runtime.disposed &&
    runtime.state === root &&
    runtime.state.world === world &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === epoch &&
    runtime.players === directory &&
    added.get(runtime)?.get(actor.id)?.actor === actor &&
    added.get(runtime)?.get(actor.id)?.state === state &&
    state.downed === true &&
    isWorldActor(runtime, actor);
  // Close reentrant actions before a detector can call another actor workflow. Do not add the
  // browser panel's attributes lock: native downed input is already locked, including reload,
  // and trusted teammate rescue must not inherit a stranded local death-panel lock.
  state.downed = true;
  clearMonsterTargetsForActor(runtime, actor);
  const effects = {
    playDeathSound: () => recordActorAudioWithRuntime(runtime, actor, '玩家死亡'),
    getEmit: () => getWorldGameEventForRuntime(runtime, actor, current),
  };
  announceActorDeath(actor, effects);
  if (!current()) return true;
  // Ordinary singleplayer announces at begin-death and again at the ordinary death panel;
  // hardcore goes directly from the first announcement to its ending instead.
  if (root.game.自定义游戏设置?.极限模式 !== true) announceActorDeath(actor, effects);
  if (!current()) return true;
  // Restore/pay the real owner stone first. Restoring ordinary room doors before the arena's
  // own restore would invalidate its lease or let its backup re-seal a failed challenge.
  if (finishWorldSurvivalStoneForActor(runtime, actor, 'down')) clearMonsterTargetsForActor(runtime, actor);
  if (!current()) return true;
  try {
    cleanupWorldActorDownedBody(runtime, actor, current);
  } finally {
    // Existing down listeners release their own dialogue/shop/upgrade leases and suspend pets.
    // Cleanup must not delete this rescuable body or forcibly release a living teammate's lock.
    if (current()) {
      departWorldActorRoomChallenge(runtime, actor, current);
      recordWorldHardcoreDeath(runtime, actor, source);
      if (current()) {
        markLocalIlluminationStale(runtime);
        runtime.events?.emit?.('actor:down', { id: actor.id, reason: source });
      }
    }
  }
  return true;
}

/** Deliberate U death bypasses defenses just as the original death hotkey; it spends no turn. */
export function selfDestructWorldActor(runtime, id) {
  const actor = standingActor(runtime, id),
    entry = added.get(runtime)?.get(id);
  if (!actor || entry?.actor !== actor || !(actor.attributes.当前生命值 > 0))
    return { ok: false, code: 'INVALID_ACTOR' };
  if (runtime.state.game.自定义游戏设置?.极限模式 === true) {
    runtime.events?.emit?.('actor:notification', {
      id,
      message: '不支持在极限模式自杀',
      level: '错误',
    });
    return { ok: false, code: 'SELF_DESTRUCT_DISABLED' };
  }
  if (runtime.state.game.游戏状态 !== '游戏中' || actor.attributes.允许移动 !== 0)
    return { ok: false, code: 'LOCKED' };
  actor.attributes.当前生命值 = 0;
  return settleWorldActorDeath(runtime, actor, entry.state, '自杀')
    ? { selfDestructed: true }
    : { ok: false, code: 'STALE_EXECUTION' };
}

export function removeWorldActor(runtime, id) {
  if (isWorldCleansingBusy(runtime) || isWorldShrineBusy(runtime) || isWorldNativeInteractionBusy(runtime))
    return false;
  const entry = added.get(runtime)?.get(id);
  if (!entry) return false;
  retireWorldSurvivalStoneForActor(runtime, entry.actor, 'removed');
  departWorldActorRoomChallenge(runtime, entry.actor, () => true, { removing: true });
  invalidateWorldEndingActor(runtime, entry.actor, true);
  cancelWorldActorPortal(runtime, entry.actor);
  cancelWorldActorTrade(runtime, entry.actor, 'peer-left');
  // Close the API entry before teardown can invoke callbacks. Retained statuses must not tick
  // or replay potion sources on a retired body, even when its ID is immediately reused.
  added.get(runtime).delete(id);
  entry.state.downed = true;
  retireWorldUpgradeActor(runtime, entry.actor);
  retireWorldActorFusion(runtime, entry.actor);
  cancelWorldActorShop(runtime, entry.actor);
  cancelWorldActorRepair(runtime, entry.actor);
  cancelWorldActorWish(runtime, entry.actor);
  cancelWorldActorCleansing(runtime, entry.actor);
  cancelWorldActorShrine(runtime, entry.actor);
  cancelWorldActorAltar(runtime, entry.actor);
  cancelWorldActorDialogue(runtime, entry.actor, true);
  cancelActorObstaclePlacement(runtime, entry.actor);
  cancelWorldActorWarpGate(runtime, entry.actor);
  for (const status of entry.actor.statuses) retireActorStatusEffect(status);
  entry.actor.statuses = [];
  entry.actor.itemTargetHandler = null;
  const errors = [];
  const cleanup = (run) => {
    try {
      return run();
    } catch (error) {
      errors.push(error);
      return false;
    }
  };
  for (const cancel of [
    cancelWorldActorGrapple,
    cancelWorldActorSniper,
    cancelWorldTrackingWind,
    cancelChargedWandPlants,
    cancelNativeSeedPlants,
    cancelSkeletonMinions,
    cancelWorldActorPets,
    cancelWorldActorScrolls,
    cancelWorldExploration,
    cancelWorldActorFireEffects,
  ])
    cleanup(() => cancel(runtime, entry.actor));
  // Retire captured attacks and copied body coordinates too, not only direct target aliases.
  cleanup(() => clearMonsterTargetsForActor(runtime, entry.actor));
  retireWorldActorProfession(entry.actor);
  forgetActorRules(runtime, entry.actor);
  const removed =
    runtime.players.has(id) && runtime.players.require(id) === entry.actor
      ? cleanup(() => runtime.players.remove(id))
      : false;
  if (errors.length) throw errors[0];
  return removed;
}

/** Whole-session reset removes only this host's extra bodies, never the local player or DTOs. */
export function clearWorldActors(runtime) {
  if (isWorldTradeBusy(runtime)) return 0;
  const entries = added.get(runtime);
  if (!entries?.size || clearing.has(runtime)) return 0;
  clearing.set(runtime, true);
  let removed = 0;
  const errors = [];
  try {
    for (const id of [...entries.keys()]) {
      try {
        if (removeWorldActor(runtime, id)) removed++;
      } catch (error) {
        errors.push(error);
      }
    }
  } finally {
    clearing.delete(runtime);
  }
  if (errors.length) throw errors[0];
  return removed;
}

/**
 * A plain view for whoever relays the world: id, cell, health, energy, downed, statuses, the
 * backpack's item names (背包) and its items with the ids the item actions take (物品).
 */
export function listWorldActors(runtime) {
  return [...(added.get(runtime)?.values() ?? [])].map(({ actor, state }) => ({
    id: actor.id,
    x: actor.position.x,
    y: actor.position.y,
    生命: actor.attributes.当前生命值,
    最大生命: actor.attributes.生命值,
    能量: actor.attributes.当前能量值,
    倒地: state.downed === true,
    状态: actor.statuses.map((status) => status.类型),
    背包: [...actor.inventory.values()].map((item) => item.名称),
    物品: [...actor.inventory.values()].map((item) => ({
      id: item.唯一标识?.toString(),
      名称: item.名称,
      数量: item.堆叠数量,
      已装备: item.已装备 === true,
    })),
  }));
}

/** Another player able to act on their items: added, and not down. */
function standingActor(runtime, id) {
  const entry = added.get(runtime)?.get(id);
  return entry &&
    !hasWorldTeamRecovery(runtime) &&
    !isWorldSwitchBusy(runtime) &&
    !isWorldObstacleBusy(runtime) &&
    !(
      isWorldBombBusy(runtime) ||
      isWorldConsumableBusy(runtime) ||
      isWorldSeedBusy(runtime) ||
      isWorldCleansingBusy(runtime) ||
      isWorldShrineBusy(runtime) ||
      isWorldNativeInteractionBusy(runtime)
    ) &&
    !entry.state.downed &&
    !hasWorldActorTrade(runtime, entry.actor) &&
    !hasWorldActorAltar(runtime, entry.actor) &&
    !hasWorldActorDialogue(runtime, entry.actor) &&
    !hasWorldSurvivalStoneConfirm(runtime, entry.actor) &&
    !isWorldActorShopBusy(runtime, entry.actor) &&
    !isWorldActorFusionBusy(runtime, entry.actor) &&
    !isWorldActorRepairBusy(runtime, entry.actor) &&
    !isWorldActorWishBusy(runtime, entry.actor) &&
    !isWorldUpgradeBusy(runtime, entry.actor)
    ? entry.actor
    : null;
}

/** The local player or another player, by id. */
function anyActor(runtime, id) {
  const local = getLocalActor(runtime);
  const actor = id === local.id ? local : (added.get(runtime)?.get(id)?.actor ?? null);
  return isWorldTradeBusy(runtime) || hasWorldActorTrade(runtime, actor) ? null : actor;
}

/** One item action of another player on an item of theirs (application/world-actor-items.js). */
function itemAction(runtime, id, itemId, action) {
  const actor = standingActor(runtime, id);
  const item = actor && findActorItem(actor, itemId);
  return item ? action(runtime, actor, item) : null;
}

function useWorldItem(runtime, id, itemId, mode) {
  const actor = standingActor(runtime, id);
  if (!actor) return null;
  const item =
    findActorItem(actor, itemId) ??
    actor.activePets.find((pet) => pet?.唯一标识 === itemId || pet?.唯一标识?.toString() === itemId);
  return item ? useActorItem(runtime, actor, item, mode) : null;
}

/** Hand an item between any two players (the local one included); the giver must be standing. */
export function giveWorldItem(runtime, fromId, toId, itemId) {
  if (
    isWorldSwitchBusy(runtime) ||
    isWorldObstacleBusy(runtime) ||
    isWorldBombBusy(runtime) ||
    isWorldConsumableBusy(runtime) ||
    isWorldSeedBusy(runtime) ||
    isWorldCleansingBusy(runtime) ||
    isWorldShrineBusy(runtime) ||
    isWorldNativeInteractionBusy(runtime)
  )
    return null;
  const from = anyActor(runtime, fromId);
  const to = anyActor(runtime, toId);
  if (
    isWorldActorShopBusy(runtime, from) ||
    isWorldActorShopBusy(runtime, to) ||
    isWorldActorFusionBusy(runtime, from) ||
    isWorldActorFusionBusy(runtime, to) ||
    isWorldActorRepairBusy(runtime, from) ||
    isWorldActorRepairBusy(runtime, to) ||
    isWorldActorWishBusy(runtime, from) ||
    isWorldActorWishBusy(runtime, to) ||
    isWorldUpgradeBusy(runtime, from) ||
    isWorldUpgradeBusy(runtime, to) ||
    hasWorldActorAltar(runtime, from) ||
    hasWorldActorAltar(runtime, to) ||
    hasWorldActorDialogue(runtime, from) ||
    hasWorldActorDialogue(runtime, to)
  )
    return null;
  if (!from || !to || (from !== getLocalActor(runtime) && !standingActor(runtime, fromId))) return null;
  const item = findActorItem(from, itemId);
  return item ? giveActorItem(runtime, from, to, item) : null;
}

export function moveWorldActor(runtime, id, x, y) {
  const entry = added.get(runtime)?.get(id);
  if (
    !entry ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    isWorldSwitchBusy(runtime) ||
    isWorldObstacleBusy(runtime) ||
    isWorldBombBusy(runtime) ||
    isWorldConsumableBusy(runtime) ||
    isWorldSeedBusy(runtime) ||
    isWorldCleansingBusy(runtime) ||
    isWorldShrineBusy(runtime) ||
    isWorldNativeInteractionBusy(runtime) ||
    hasWorldActorTrade(runtime, entry.actor) ||
    isWorldActorShopBusy(runtime, entry.actor) ||
    isWorldActorFusionBusy(runtime, entry.actor) ||
    isWorldActorRepairBusy(runtime, entry.actor) ||
    isWorldActorWishBusy(runtime, entry.actor) ||
    isWorldUpgradeBusy(runtime, entry.actor)
  )
    return false;
  cancelWorldActorShop(runtime, entry.actor);
  cancelWorldActorRepair(runtime, entry.actor);
  cancelWorldActorWish(runtime, entry.actor);
  cancelWorldActorShrine(runtime, entry.actor);
  cancelWorldActorAltar(runtime, entry.actor);
  cancelWorldActorDialogue(runtime, entry.actor);
  cancelWorldActorGrapple(runtime, entry.actor);
  cancelWorldActorWarpGate(runtime, entry.actor);
  entry.actor.position.x = x;
  entry.actor.position.y = y;
  markLocalIlluminationStale(runtime);
  return true;
}

function recordWorldActorDirection(runtime, actor, dx, dy) {
  const direction = dy < 0 ? '上' : dy > 0 ? '下' : dx < 0 ? '左' : '右';
  actor.lastMoveDirection = direction;
  const configured = runtime.data.调试序列?.length;
  const limit = Number.isSafeInteger(configured) && configured > 0 ? Math.min(configured, 64) : 10;
  actor.movementHistory.push(direction);
  if (actor.movementHistory.length > limit) actor.movementHistory = actor.movementHistory.slice(-limit);
}

/** A stationary native action: statuses may expire, but no move, grapple or landing is replayed. */
export function waitWorldActor(
  runtime,
  id,
  { actor: expectedActor = null, fromRest = false, processTurn } = {},
) {
  const actor = standingActor(runtime, id);
  if (
    !actor ||
    typeof fromRest !== 'boolean' ||
    (expectedActor !== null && expectedActor !== actor) ||
    (processTurn !== undefined && typeof processTurn !== 'function')
  )
    return null;
  const directory = runtime.players,
    state = runtime.state,
    world = state.world,
    game = state.game,
    dungeon = world.地牢,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    attributes = actor.attributes,
    position = actor.position;
  const current = () =>
    !runtime.disposed &&
    !state.network?.联机模式 &&
    runtime.players === directory &&
    runtime.state === state &&
    state.world === world &&
    state.game === game &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === epoch &&
    directory.has(id) &&
    directory.require(id) === actor &&
    isWorldActor(runtime, actor) &&
    standingActor(runtime, id) === actor &&
    actor.attributes === attributes &&
    actor.position === position &&
    attributes.当前生命值 > 0 &&
    attributes.允许移动 <= 0 &&
    !hasWorldEnding(runtime) &&
    !isWorldEndingExecutionBusy(runtime) &&
    !isWorldTeamRecoveryBusy(runtime) &&
    !hasWorldUpgradePhase(runtime) &&
    !hasWorldTeamFloorReward(runtime);
  if (!current()) return null;
  if (fromRest && (actor.statuses.length > 0 || game.自定义全局设置?.禁用休息)) return null;
  const history = actor.movementHistory;
  if (!Array.isArray(history) || Object.getPrototypeOf(history) !== Array.prototype) return null;
  const configured = runtime.data.调试序列?.length;
  const limit = Number.isSafeInteger(configured) && configured > 0 ? Math.min(configured, 64) : 10;
  if (!current() || actor.movementHistory !== history) return null;
  if (!fromRest) {
    Array.prototype.push.call(history, '等待');
    if (history.length > limit) actor.movementHistory = Array.prototype.slice.call(history, -limit);
  }
  if (!current()) return null;
  // The host owns this one synchronous turn. Do not reject a completed turn
  // merely because its normal effects then downed this actor or changed floors.
  if (processTurn?.(actor) === false) return null;
  return { waited: true };
}

/**
 * One movement intent of another player, decided by the rules: into a living monster is a melee
 * hit for `damage` (from the player's weapon, which the rules host knows; the monster's damage rules credit
 * that player: knockback away from them, their energy on a kill); otherwise a move when the game's
 * own 检查移动可行性 allows it, followed by the landing
 * rules for that player (处理玩家着陆效果: pickups into their backpack, traps, terrain, stairs).
 * Active equipment and attributes supply the original movement budget; ice adds its bounded
 * extra steps. Every traversed cell settles its own landing, not another shared turn.
 * Their statuses apply as to the local player: 冻结 and 牵制 hold them in place, 眩晕 sends them a
 * random open way. A downed player does nothing. Returns { moved } / { attacked, killed } / null.
 */
export function stepWorldActor(runtime, id, dx, dy, options = {}) {
  const actor = added.get(runtime)?.get(id)?.actor;
  if (!actor) return null;
  let moving = movingActors.get(runtime);
  if (!moving) movingActors.set(runtime, (moving = new WeakSet()));
  if (moving.has(actor)) return null;
  moving.add(actor);
  try {
    return runWorldActorMovement(runtime, id, dx, dy, options);
  } finally {
    moving.delete(actor);
  }
}

/** One admitted native edge budget; all step/box/scroll/curse phases use the original kernels. */
function runWorldActorMovement(
  runtime,
  id,
  dx,
  dy,
  {
    damage = null,
    processTurn,
    processMovementTurn,
    maxSteps,
    reportFootsteps = false,
    partyWalkThrough = false,
  } = {},
) {
  const entry = added.get(runtime)?.get(id);
  const unit = (d) => d === -1 || d === 0 || d === 1;
  if (
    !entry ||
    entry.state.downed ||
    isWorldSwitchBusy(runtime) ||
    isWorldObstacleBusy(runtime) ||
    isWorldBombBusy(runtime) ||
    isWorldConsumableBusy(runtime) ||
    isWorldSeedBusy(runtime) ||
    isWorldCleansingBusy(runtime) ||
    isWorldShrineBusy(runtime) ||
    isWorldNativeInteractionBusy(runtime) ||
    !unit(dx) ||
    !unit(dy) ||
    (dx === 0 && dy === 0) ||
    (processMovementTurn !== undefined && typeof processMovementTurn !== 'function') ||
    typeof reportFootsteps !== 'boolean' ||
    (maxSteps !== undefined && (!Number.isSafeInteger(maxSteps) || maxSteps < 1 || maxSteps > 512)) ||
    (damage !== null && (!Number.isFinite(damage) || damage < 0))
  )
    return null;
  const { actor } = entry;
  const result = (value, footsteps = 0) => (reportFootsteps && value ? { ...value, footsteps } : value);
  if (
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 > 0 ||
    hasWorldActorTrade(runtime, actor) ||
    hasWorldActorAltar(runtime, actor) ||
    hasWorldActorDialogue(runtime, actor) ||
    isWorldActorFusionBusy(runtime, actor) ||
    isWorldActorRepairBusy(runtime, actor) ||
    isWorldActorWishBusy(runtime, actor) ||
    isWorldUpgradeBusy(runtime, actor)
  )
    return null;
  const { position } = actor;
  const intendedFence = runtime.state.world.地牢[position.y + dy]?.[position.x + dx]?.关联物品;
  if (nativeWorldFenceKind(runtime, intendedFence)) {
    // Original moveActor checks the intended fence before status redirection, movement or grapple cancellation.
    const outcome = interactWorldActorFence(runtime, actor, intendedFence, { processTurn });
    return outcome.used === true ? result({ ...outcome, moved: false, interacted: true }) : null;
  }
  const has = (type) => actor.statuses.some((status) => status.类型 === type);
  const directory = runtime.players,
    state = runtime.state,
    world = state.world,
    game = state.game,
    rules = runtime.rules,
    data = runtime.data,
    types = runtime.types,
    dungeon = world.地牢,
    roomMap = world.房间地图,
    size = world.地牢大小,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    inventory = actor.inventory,
    attributes = actor.attributes;
  let expectedX = position.x,
    expectedY = position.y;
  const sameRoots = () =>
    !runtime.disposed &&
    !state.network?.联机模式 &&
    runtime.players === directory &&
    runtime.state === state &&
    state.world === world &&
    state.game === game &&
    runtime.rules === rules &&
    runtime.data === data &&
    runtime.types === types &&
    world.地牢 === dungeon &&
    world.房间地图 === roomMap &&
    world.地牢大小 === size &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === epoch &&
    added.get(runtime)?.get(id) === entry &&
    directory.has(id) &&
    directory.require(id) === actor &&
    isWorldActor(runtime, actor) &&
    actor.position === position &&
    actor.inventory === inventory &&
    actor.attributes === attributes;
  const sameBody = () => sameRoots() && position.x === expectedX && position.y === expectedY;
  const live = () => sameBody() && !entry.state.downed && attributes.当前生命值 > 0;
  const ready = () =>
    live() &&
    attributes.允许移动 <= 0 &&
    standingActor(runtime, id) === actor &&
    !hasWorldEnding(runtime) &&
    !isWorldEndingExecutionBusy(runtime) &&
    !isWorldTeamRecoveryBusy(runtime) &&
    !hasWorldUpgradePhase(runtime) &&
    !hasWorldTeamFloorReward(runtime);
  const mobile = () => ready() && !has('冻结') && !has('牵制');
  const settleMovementTurn = () => {
    if (!live() || !processMovementTurn) return;
    processMovementTurn(actor);
    // Conveyor/wind effects may move this same body during its real shared turn. Adopt only
    // that live generation's position; a new floor, attributes bundle or body stops the tail.
    if (sameRoots()) {
      expectedX = position.x;
      expectedY = position.y;
    }
  };
  if (!ready()) return null;
  const frozen = has('冻结');
  const constrained = has('牵制');
  const traversal = createWorldActorMobilityTraversal(runtime, actor);
  // Only a walking edge can share a teammate's cell. Box destinations, placement and other
  // movement abilities still check the physical actors in their existing rule.
  const walkingEdge = (x, y, nx, ny) => traversal.edge(x, y, nx, ny, false, partyWalkThrough);
  const canTraverse = (x, y, nx, ny) => mobile() && walkingEdge(x, y, nx, ny) && mobile();
  const canReachMelee = (x, y) =>
    mobile() && traversal.edge(position.x, position.y, x, y, false, true) && mobile();
  const canPrepareTraverse = (x, y, nx, ny) => ready() && walkingEdge(x, y, nx, ny) && ready();
  if (has('眩晕')) {
    const open = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ].filter(([ox, oy]) => canPrepareTraverse(position.x, position.y, position.x + ox, position.y + oy));
    if (open.length === 0) {
      dx = 0;
      dy = 0;
    } else [dx, dy] = open[Math.floor(game.prng() * open.length)];
  }
  if (!ready()) return null;
  const x = position.x + dx;
  const y = position.y + dy;
  const cell = dungeon[y]?.[x];
  if (!cell) return null;
  const monster = cell.关联怪物;
  const melee = damage > 0 && isWorldWeaponTarget(runtime, monster);
  // Melee does not move the body, so it can still hit a monster sharing another player's cell.
  // Players fight with their weapons, which the rules host knows: with a damage the step is a hit;
  // without one it walks onto the cell, as the local player does (monsters do not block players).
  if (melee && canReachMelee(x, y)) {
    cancelWorldActorGrapple(runtime, actor);
    if (!ready()) return null;
    Reflect.apply(monster.受伤, monster, [damage, position]);
    settleMovementTurn();
    return result({ attacked: true, killed: !(monster.当前生命值 > 0) });
  }
  // The unit network intent never supplies the number of steps. Query the selected
  // body's live active page and origin terrain, just as the local input does.
  const environments = data.环境类型;
  const baseSteps = getActorMovementSteps(
    actor,
    { dungeon, environments: environments ?? {} },
    {
      waterShoes: typeof types.水鞋 === 'function' ? types.水鞋 : MissingMovementEquipment,
      horse: typeof types.马 === 'function' ? types.马 : MissingMovementEquipment,
    },
  );
  if (!ready() || !Number.isSafeInteger(baseSteps) || baseSteps <= 0) return null;
  // Minimal rules fixtures without the environment enum retain an ordinary step.
  const iceSteps =
    environments?.冰 !== undefined && environments?.血冰 !== undefined
      ? countActorIceSteps(
          actor,
          dx,
          dy,
          frozen,
          constrained,
          { dungeon, environments },
          { getCanMove: () => canPrepareTraverse },
        )
      : 0;
  // Automatic routes may cap this one intent at a corner/end. No cap is sent for manual input,
  // which retains its entire native equipment/ice budget; a cap can never grant extra movement.
  const steps = limitStrideToBoard(
    position.x, position.y, dx, dy, Math.min(baseSteps + (iceSteps ?? 0), maxSteps ?? Infinity), size,
  );
  const targetX = position.x + dx * steps,
    targetY = position.y + dy * steps;
  if (!ready() || steps < 1) return null;
  // Original prepareMovement (including status redirection and bounds) precedes grapple cancellation.
  cancelWorldActorGrapple(runtime, actor);
  if (!ready()) return null;
  const digging = digWorldActorWall(runtime, actor, dx, dy, ready);
  if (!digging.ok || !ready()) return null;
  if (melee && isWorldWeaponTarget(runtime, monster) && canReachMelee(x, y)) {
    Reflect.apply(monster.受伤, monster, [damage, position]);
    settleMovementTurn();
    return result({ attacked: true, killed: !(monster.当前生命值 > 0) });
  }
  let moved = false;
  const expired = new TypeError('Native movement landing changed its actor or floor');
  const landing = (fromX, fromY, nextX, nextY) => {
    if (
      !sameRoots() ||
      fromX !== expectedX ||
      fromY !== expectedY ||
      position.x !== nextX ||
      position.y !== nextY
    )
      throw expired;
    expectedX = nextX;
    expectedY = nextY;
    moved = true;
    markLocalIlluminationStale(runtime);
    if (!live()) return true;
    const interrupted = rules.turns.处理玩家着陆效果.call(void 0, fromX, fromY, nextX, nextY, actor);
    return interrupted || !live();
  };
  const movementPorts = createWorldActorMovementEffects(runtime, actor, live, canTraverse, landing);
  const movement = {
    dx: dx * steps,
    dy: dy * steps,
    x: targetX,
    y: targetY,
    remainingSteps: steps,
    frozen,
    constrained,
  };
  try {
    const travel = advanceMovement(
      actor,
      movement,
      movementPorts.terrain,
      movementPorts.types,
      movementPorts.effects,
    );
    if (live() && world.地牢生成方式 === 'default')
      enterWorldActorSpecialRoom(runtime, actor, position.x, position.y);
    // As in settleActorMovement: one shared turn follows completed steps or a held move,
    // not each traversed cell, a dig-only attempt, or a landing which interrupted the step.
    if (travel.moved > 0 || frozen || constrained) settleMovementTurn();
    if (movementPorts.current()) movementPorts.usePortal();
    if (movementPorts.current() && (travel.moved > 0 || frozen)) {
      recordWorldActorDirection(runtime, actor, dx, dy);
      movementPorts.activateEquipment();
      if (movementPorts.current() && world.当前天气效果.includes('诡魅'))
        refreshWorldActorEerieRooms(
          runtime,
          actor,
          position.x - movement.dx,
          position.y - movement.dy,
          position.x,
          position.y,
        );
    }
    if (movementPorts.current()) movementPorts.dropItem();
  } catch (error) {
    if (error !== expired && error !== movementPorts.expired) throw error;
  }
  return result(
    moved
      ? { moved: true }
      : frozen || constrained
        ? { moved: false, held: true }
        : digging.dug
          ? { moved: false, dug: true }
          : null,
    movementPorts.footsteps,
  );
}

/** Read only the current registered body's backing flag, including a trusted zero-HP body. */
export function isWorldActorDowned(runtime, actor) {
  const entry = actor && added.get(runtime)?.get(actor.id);
  return Boolean(
    entry &&
      entry.actor === actor &&
      isWorldActor(runtime, actor) &&
      (entry.state.downed === true || actor.attributes.当前生命值 <= 0),
  );
}

/** Back up from 倒地 with trusted positive HP, capped by the existing damage/healing rule. */
export function reviveWorldActor(runtime, id, health) {
  if (runtime.state.game.自定义游戏设置?.极限模式 === true || hasWorldEnding(runtime)) return false;
  if (hasWorldTeamRecovery(runtime) || isWorldTeamRecoveryBusy(runtime)) return false;
  if (isWorldCleansingBusy(runtime) || isWorldShrineBusy(runtime) || isWorldNativeInteractionBusy(runtime))
    return false;
  const entry = added.get(runtime)?.get(id);
  if (!entry || !isWorldActorDowned(runtime, entry.actor) || !Number.isFinite(health) || !(health > 0))
    return false;
  const maximum = 100 + (entry.actor.attributes.最大生命值加成 || 0);
  if (!Number.isFinite(maximum) || !(maximum > 0)) return false;
  cancelWorldActorTrade(runtime, entry.actor, 'peer-down');
  cancelWorldActorAltar(runtime, entry.actor);
  cancelWorldActorDialogue(runtime, entry.actor);
  // Older runs can retain a status appended after the first down cleanup. Retire
  // its real source/charge before rescue; simply pausing it while down would let
  // it burn the newly revived body. Full-kernel respawn has its own guarded path.
  const actor = entry.actor,
    root = runtime.state,
    world = root.world,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    directory = runtime.players,
    attributes = actor.attributes;
  const current = () =>
    !runtime.disposed &&
    runtime.state === root &&
    runtime.state.world === world &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === epoch &&
    runtime.players === directory &&
    added.get(runtime)?.get(id) === entry &&
    actor.attributes === attributes &&
    isWorldActorDowned(runtime, actor);
  cleanupWorldActorDownedBody(runtime, actor, current);
  if (!current()) return false;
  const restoredMaximum = 100 + (attributes.最大生命值加成 || 0);
  if (!Number.isFinite(restoredMaximum) || !(restoredMaximum > 0)) return false;
  attributes.当前生命值 = Math.min(health, restoredMaximum);
  entry.state.downed = false;
  markLocalIlluminationStale(runtime);
  return true;
}

/** Trusted full-kernel completion: validate the whole actual cohort before clearing any down flag. */
export function completeWorldActorRespawn(runtime, cohort) {
  if (
    runtime.state.game.自定义游戏设置?.极限模式 === true ||
    !isWorldTeamRecoveryBusy(runtime) ||
    !Array.isArray(cohort) ||
    !cohort.length ||
    new Set(cohort).size !== cohort.length
  )
    return false;
  const entries = cohort.map((actor) => added.get(runtime)?.get(actor?.id));
  if (
    !entries.every(
      (entry, index) =>
        entry &&
        entry.actor === cohort[index] &&
        isWorldActor(runtime, entry.actor) &&
        Number.isFinite(entry.actor.attributes.当前生命值) &&
        entry.actor.attributes.当前生命值 > 0,
    )
  )
    return false;
  for (const entry of entries) entry.state.downed = false;
  markLocalIlluminationStale(runtime);
  return true;
}

export function createWorldActorsApi(runtime) {
  return Object.freeze({
    add: (id, options) =>
      addWorldActor(runtime, id, options) && listWorldActors(runtime).find((a) => a.id === id),
    remove: (id) => removeWorldActor(runtime, id),
    move: (id, x, y) => moveWorldActor(runtime, id, x, y),
    step: (id, dx, dy, options) => stepWorldActor(runtime, id, dx, dy, options),
    wait: (id, options) => waitWorldActor(runtime, id, options),
    selfDestruct: (id) => selfDestructWorldActor(runtime, id),
    revive: (id, health) => reviveWorldActor(runtime, id, health),
    rescue: (id, { allowSameCell } = {}) =>
      requestWorldActorRescue(runtime, standingActor(runtime, id), {
        allowSameCell,
        isDowned: (actor) => isWorldActorDowned(runtime, actor),
        revive: (actor, health) => reviveWorldActor(runtime, actor.id, health),
      }),
    use: (id, itemId, mode) => useWorldItem(runtime, id, itemId, mode),
    place: (id, request) => {
      const actor = standingActor(runtime, id);
      return actor ? placeActorObstacle(runtime, actor, request) : { used: false, code: 'INVALID_ACTOR' };
    },
    reclaimObstacle: (id) => {
      const actor = standingActor(runtime, id);
      const obstacle = actor && runtime.state.world.地牢[actor.position.y]?.[actor.position.x]?.关联物品;
      return actor ? reclaimActorObstacle(runtime, actor, obstacle) : { used: false, code: 'INVALID_ACTOR' };
    },
    reclaimPlant: (id) => {
      const actor = standingActor(runtime, id);
      const plant = actor && runtime.state.world.地牢[actor.position.y]?.[actor.position.x]?.关联物品;
      return actor ? reclaimActorSeedPlant(runtime, actor, plant) : { used: false, code: 'INVALID_ACTOR' };
    },
    toggleSwitch: (id, request) => {
      const actor = standingActor(runtime, id);
      return actor ? toggleWorldActorSwitch(runtime, actor, request) : { used: false, code: 'INVALID_ACTOR' };
    },
    beginUpgrade: (rewardId, actorIds = [...(added.get(runtime)?.keys() ?? [])]) =>
      isWorldShrineBusy(runtime) ||
      isWorldNativeInteractionBusy(runtime) ||
      actorIds.some(
        (id) =>
          hasWorldActorAltar(runtime, anyActor(runtime, id)) ||
          hasWorldActorDialogue(runtime, anyActor(runtime, id)),
      )
        ? false
        : beginWorldUpgrade(runtime, rewardId, actorIds),
    upgrade: (id) => getWorldUpgrade(runtime, anyActor(runtime, id)),
    finishUpgrade: (id, request) =>
      isWorldShrineBusy(runtime) || isWorldNativeInteractionBusy(runtime)
        ? { used: false, code: 'BUSY' }
        : finishWorldUpgrade(runtime, anyActor(runtime, id), request),
    interaction: (id) => {
      const survival = getWorldSurvivalStoneInteraction(runtime, anyActor(runtime, id));
      if (survival) return survival;
      const dialogue = getWorldActorDialogueInteraction(runtime, anyActor(runtime, id));
      if (dialogue) return dialogue;
      const altar = getWorldActorAltarInteraction(runtime, anyActor(runtime, id));
      if (altar) return altar;
      const shrine = getWorldActorShrineInteraction(runtime, anyActor(runtime, id));
      if (shrine) return shrine;
      const cleansing = getWorldActorCleansingInteraction(runtime, anyActor(runtime, id));
      if (cleansing) return cleansing;
      const upgrade = getWorldUpgrade(runtime, anyActor(runtime, id));
      if (upgrade) return upgrade;
      const actor = standingActor(runtime, id);
      return actor
        ? (getActorObstaclePlacement(runtime, actor) ??
            getWorldActorRepairInteraction(runtime, actor) ??
            getWorldActorWishInteraction(runtime, actor) ??
            getWorldActorPetInteraction(runtime, actor) ??
            getWorldActorScrollInteraction(runtime, actor) ??
            getWorldActorWarpGateInteraction(runtime, actor) ??
            getWorldActorShopInteraction(runtime, actor))
        : null;
    },
    confirmAction: (id, action, data) => {
      if (action === 'continueAdventure')
        return confirmWorldEndingContinuation(runtime, added.get(runtime)?.get(id)?.actor ?? null, data);
      if (action === 'teamRecovery' || action === 'teamRestart')
        return settleWorldTeamRecovery(runtime, added.get(runtime)?.get(id)?.actor ?? null, data, action);
      if (action === 'challengeStone')
        return settleWorldSurvivalStone(runtime, added.get(runtime)?.get(id)?.actor ?? null, data);
      if (isWorldNativeInteractionBusy(runtime)) return { used: false, code: 'BUSY' };
      if (action === 'dialogue') return settleWorldActorDialogue(runtime, anyActor(runtime, id), data);
      if (action === 'feeNpc') return settleWorldActorFeeNpc(runtime, anyActor(runtime, id), data);
      if (hasWorldActorDialogue(runtime, anyActor(runtime, id))) return { used: false, code: 'BUSY' };
      if (action === 'altar')
        return isWorldShrineBusy(runtime)
          ? { used: false, code: 'BUSY' }
          : settleWorldActorAltar(runtime, anyActor(runtime, id), data);
      if (hasWorldActorAltar(runtime, anyActor(runtime, id))) return { used: false, code: 'BUSY' };
      if (action === 'shrine') return settleWorldActorShrine(runtime, anyActor(runtime, id), data);
      if (isWorldShrineBusy(runtime)) return { used: false, code: 'BUSY' };
      if (action === 'cleansingStone') return settleWorldActorCleansing(runtime, anyActor(runtime, id), data);
      const actor = standingActor(runtime, id);
      if (actor && action === 'placement') return closeActorObstaclePlacement(runtime, actor, data);
      if (actor && action === 'pet') return confirmWorldActorPetInteraction(runtime, actor, data);
      if (actor && action === 'warpGate') return confirmWorldActorWarpGate(runtime, actor, data);
      if (actor && action === 'shop') return closeWorldActorShop(runtime, actor, data);
      if (actor && action === 'repair') return closeWorldActorRepair(runtime, actor, data);
      if (actor && action === 'wishingWell') return closeWorldActorWish(runtime, actor, data);
      return actor && action === 'scroll' && data
        ? confirmWorldActorScrollInteraction(runtime, actor, data.sessionId, data)
        : { used: false };
    },
    useTranslocate: (id, itemId, x, y, nearby = false) =>
      itemAction(runtime, id, itemId, (host, actor, item) => {
        adoptWorldActorItem(host, actor, item, itemDomainsFor(host, actor));
        return useWorldActorTranslocation(host, actor, item, x, y, nearby);
      }),
    useSniper: (id, itemId, x, y) =>
      itemAction(runtime, id, itemId, (host, actor, item) => useActorSniper(host, actor, item, x, y)),
    equip: (id, itemId) => itemAction(runtime, id, itemId, equipActorItem),
    unequip: (id, itemId) => itemAction(runtime, id, itemId, unequipActorItem),
    fusion: (id) => viewWorldActorFusion(runtime, anyActor(runtime, id)),
    fuseAdd: (id, request) => {
      const actor = standingActor(runtime, id);
      return actor
        ? performWorldActorFusion(runtime, actor, 'add', request)
        : { used: false, code: 'INVALID_ACTOR' };
    },
    fuseRemove: (id, request) => {
      const actor = standingActor(runtime, id);
      return actor
        ? performWorldActorFusion(runtime, actor, 'remove', request)
        : { used: false, code: 'INVALID_ACTOR' };
    },
    fuseExec: (id, request) => {
      const actor = standingActor(runtime, id);
      return actor
        ? performWorldActorFusion(runtime, actor, 'execute', request)
        : { used: false, code: 'INVALID_ACTOR' };
    },
    shop: (id, x, y) => {
      const actor = standingActor(runtime, id);
      const npc =
        Number.isSafeInteger(x) && Number.isSafeInteger(y)
          ? runtime.state.world.地牢[y]?.[x]?.关联物品
          : null;
      return actor && npc && beginWorldActorShop(runtime, actor, npc)
        ? getWorldActorShopInteraction(runtime, actor)
        : null;
    },
    dialogue: (id, x, y) => {
      const existing = getWorldActorDialogueInteraction(runtime, anyActor(runtime, id));
      if (existing) return existing;
      const actor = standingActor(runtime, id),
        npc =
          Number.isSafeInteger(x) && Number.isSafeInteger(y)
            ? runtime.state.world.地牢[y]?.[x]?.关联物品
            : null;
      return actor &&
        (isNativeDialogueNpc(runtime, npc) || nativeFeeNpcKind(runtime, npc)) &&
        Reflect.apply(npc.尝试互动, npc, [actor]) !== false
        ? getWorldActorDialogueInteraction(runtime, actor)
        : null;
    },
    buy: (id, request) => {
      const actor = standingActor(runtime, id);
      return actor ? settleWorldActorShop(runtime, actor, 'buy', request) : { used: false };
    },
    repairStation: (id, x, y) => {
      const actor = standingActor(runtime, id);
      const station =
        Number.isSafeInteger(x) && Number.isSafeInteger(y)
          ? runtime.state.world.地牢[y]?.[x]?.关联物品
          : null;
      return actor && station && beginWorldActorRepair(runtime, actor, station)
        ? getWorldActorRepairInteraction(runtime, actor)
        : null;
    },
    repair: (id, request) => {
      const actor = standingActor(runtime, id);
      return actor ? settleWorldActorRepair(runtime, actor, request) : { used: false, code: 'INVALID_ACTOR' };
    },
    cleansingStone: (id, x, y) => {
      if (
        isWorldShrineBusy(runtime) ||
        isWorldNativeInteractionBusy(runtime) ||
        hasWorldActorDialogue(runtime, anyActor(runtime, id)) ||
        hasWorldActorAltar(runtime, anyActor(runtime, id))
      )
        return null;
      const actor = anyActor(runtime, id);
      const stone =
        Number.isSafeInteger(x) && Number.isSafeInteger(y)
          ? runtime.state.world.地牢[y]?.[x]?.关联物品
          : null;
      return actor && stone && beginWorldActorCleansing(runtime, actor, stone)
        ? getWorldActorCleansingInteraction(runtime, actor)
        : null;
    },
    cleanse: (id, request) =>
      isWorldShrineBusy(runtime) ||
      isWorldNativeInteractionBusy(runtime) ||
      hasWorldActorDialogue(runtime, anyActor(runtime, id)) ||
      hasWorldActorAltar(runtime, anyActor(runtime, id))
        ? { used: false, code: 'BUSY' }
        : settleWorldActorCleansing(runtime, anyActor(runtime, id), request),
    shrine: (id, x, y) => {
      if (
        isWorldNativeInteractionBusy(runtime) ||
        hasWorldActorAltar(runtime, anyActor(runtime, id)) ||
        hasWorldActorDialogue(runtime, anyActor(runtime, id))
      )
        return null;
      const actor = anyActor(runtime, id);
      const shrine =
        Number.isSafeInteger(x) && Number.isSafeInteger(y)
          ? runtime.state.world.地牢[y]?.[x]?.关联物品
          : null;
      return actor && shrine && beginWorldActorShrine(runtime, actor, shrine)
        ? getWorldActorShrineInteraction(runtime, actor)
        : null;
    },
    pray: (id, request) =>
      isWorldNativeInteractionBusy(runtime) ||
      hasWorldActorAltar(runtime, anyActor(runtime, id)) ||
      hasWorldActorDialogue(runtime, anyActor(runtime, id))
        ? { used: false, code: 'BUSY' }
        : settleWorldActorShrine(runtime, anyActor(runtime, id), request),
    altar: (id, x, y) => {
      if (
        isWorldShrineBusy(runtime) ||
        isWorldNativeInteractionBusy(runtime) ||
        hasWorldActorDialogue(runtime, anyActor(runtime, id))
      )
        return null;
      const actor = anyActor(runtime, id);
      const altar =
        Number.isSafeInteger(x) && Number.isSafeInteger(y)
          ? runtime.state.world.地牢[y]?.[x]?.关联物品
          : null;
      return actor && altar && beginWorldActorAltar(runtime, actor, altar)
        ? getWorldActorAltarInteraction(runtime, actor)
        : null;
    },
    offer: (id, request) =>
      isWorldShrineBusy(runtime) ||
      isWorldNativeInteractionBusy(runtime) ||
      hasWorldActorDialogue(runtime, anyActor(runtime, id))
        ? { used: false, code: 'BUSY' }
        : settleWorldActorAltar(runtime, anyActor(runtime, id), request),
    springWater: (id, x, y) => {
      const actor = anyActor(runtime, id);
      if (isWorldNativeInteractionBusy(runtime) || hasWorldActorDialogue(runtime, actor))
        return { used: false, code: 'BUSY' };
      const source =
        Number.isSafeInteger(x) && Number.isSafeInteger(y)
          ? runtime.state.world.地牢[y]?.[x]?.关联物品
          : null;
      return actor && source
        ? useWorldActorSpringWater(runtime, actor, source)
        : { used: false, code: 'INVALID_SOURCE' };
    },
    // The existing interact intent selects native sources, current cell
    // then N/E/S/W. Unsupported objects never dispatch their legacy local callbacks.
    interact: (id, { processTurn } = {}) => {
      const actor = anyActor(runtime, id);
      if (!actor || isWorldShrineBusy(runtime) || isWorldNativeInteractionBusy(runtime))
        return { used: false, code: 'INVALID_ACTOR' };
      const existing =
        (hasWorldSurvivalStonePending(runtime, actor)
          ? getWorldSurvivalStoneInteraction(runtime, actor)
          : null) ??
        getWorldActorDialogueInteraction(runtime, actor) ??
        getWorldActorAltarInteraction(runtime, actor) ??
        getWorldActorShrineInteraction(runtime, actor) ??
        getWorldActorWarpGateInteraction(runtime, actor);
      if (existing) return { used: true, interaction: existing };
      if (standingActor(runtime, id) !== actor) return { used: false, code: 'INVALID_ACTOR' };
      return interactWorldActor(runtime, actor, {
        processTurn,
        isNpc: (item) =>
          Boolean(
            isNativeDialogueNpc(runtime, item) ||
              nativeFeeNpcKind(runtime, item) ||
              worldShopKind(runtime, item),
          ),
        interactItem: (item) => {
          if (nativeWorldFenceKind(runtime, item))
            return interactWorldActorFence(runtime, actor, item, { processTurn });
          if (isNativeSurvivalStone(runtime, item)) {
            // The active monument is passive progress, even when it is
            // adjacent to a combat target. Do not claim F as a failed restart.
            if (Map.prototype.get.call(item.自定义数据, '已激活') === true) return null;
            const outcome = beginWorldSurvivalStone(runtime, actor, item);
            return outcome === true
              ? { used: true, interaction: getWorldSurvivalStoneInteraction(runtime, actor) }
              : outcome || { used: false, code: 'INVALID_SURVIVAL_SOURCE' };
          }
          if (
            item &&
            [runtime.types.奖杯物品?.prototype, runtime.types.旗帜?.prototype].includes(
              Object.getPrototypeOf(item),
            )
          )
            return interactWorldEnding(runtime, actor, item);
          if (item && Object.getPrototypeOf(item) === runtime.types.魔法水晶?.prototype)
            return item.尝试互动 === runtime.types.魔法水晶.prototype.尝试互动
              ? { used: Reflect.apply(item.尝试互动, item, [actor]) === true }
              : { used: false, code: 'INVALID_CRYSTAL_SOURCE' };
          if (item && Object.getPrototypeOf(item) === runtime.types.传送门?.prototype)
            return interactWorldPortal(runtime, actor, item);
          if (
            item &&
            runtime.state.world.地牢[actor.position.y]?.[actor.position.x]?.关联物品 === item &&
            Object.getPrototypeOf(item) === runtime.types.折跃门?.prototype
          )
            return beginWorldActorWarpGate(runtime, actor, item)
              ? { used: true, interaction: getWorldActorWarpGateInteraction(runtime, actor) }
              : { used: false, code: 'INVALID_WARP_SOURCE' };
          if (isNativeDialogueNpc(runtime, item) || nativeFeeNpcKind(runtime, item))
            return Reflect.apply(item.尝试互动, item, [actor]) !== false
              ? { used: true, interaction: getWorldActorDialogueInteraction(runtime, actor) }
              : { used: false, code: 'INVALID_NPC_SOURCE' };
          if (isNativeSpringWater(runtime, item)) return useWorldActorSpringWater(runtime, actor, item);
          if (isNativeAltar(runtime, item)) {
            // A spent altar cannot claim F ahead of the next adjacent source. Keep unclaimed stock reachable.
            if (isSpentAltar(item)) return null;
            if (
              item.自定义数据.get('激活条件') === '力量考验' &&
              Math.abs(item.x - actor.position.x) + Math.abs(item.y - actor.position.y) === 1
            )
              return strikeWorldActorAltar(runtime, actor, item);
            return beginWorldActorAltar(runtime, actor, item)
              ? { used: true, interaction: getWorldActorAltarInteraction(runtime, actor) }
              : { used: false, code: 'INVALID_ALTAR_SOURCE' };
          }
          if (isNativeShrine(runtime, item))
            return beginWorldActorShrine(runtime, actor, item)
              ? { used: true, interaction: getWorldActorShrineInteraction(runtime, actor) }
              : { used: false, code: 'INVALID_SHRINE_SOURCE' };
          if (worldShopKind(runtime, item))
            return beginWorldActorShop(runtime, actor, item)
              ? { used: true, interaction: getWorldActorShopInteraction(runtime, actor) }
              : { used: false, code: 'INVALID_SHOP_SOURCE' };
          if (isNativeRepairStation(runtime, item))
            return beginWorldActorRepair(runtime, actor, item)
              ? { used: true, interaction: getWorldActorRepairInteraction(runtime, actor) }
              : { used: false, code: 'INVALID_REPAIR_SOURCE' };
          if (isNativeWishingWell(runtime, item))
            return beginWorldActorWish(runtime, actor, item)
              ? { used: true, interaction: getWorldActorWishInteraction(runtime, actor) }
              : { used: false, code: 'INVALID_WELL_SOURCE' };
          if (item && Object.getPrototypeOf(item) === runtime.types.洗身砚?.prototype)
            return beginWorldActorCleansing(runtime, actor, item)
              ? { used: true, interaction: getWorldActorCleansingInteraction(runtime, actor) }
              : { used: false, code: 'INVALID_CLEANSING_SOURCE' };
          if (
            isNativePlacedObstacle(runtime, item) &&
            runtime.state.world.地牢[actor.position.y]?.[actor.position.x]?.关联物品 === item
          )
            return reclaimActorObstacle(runtime, actor, item);
          return null;
        },
      });
    },
    wishingWell: (id, x, y) => {
      const actor = standingActor(runtime, id);
      const well =
        Number.isSafeInteger(x) && Number.isSafeInteger(y)
          ? runtime.state.world.地牢[y]?.[x]?.关联物品
          : null;
      return actor && well && beginWorldActorWish(runtime, actor, well)
        ? getWorldActorWishInteraction(runtime, actor)
        : null;
    },
    wish: (id, request) => {
      const actor = standingActor(runtime, id);
      return actor ? settleWorldActorWish(runtime, actor, request) : { used: false, code: 'INVALID_ACTOR' };
    },
    sell: (id, request) => {
      const actor = standingActor(runtime, id);
      return actor ? settleWorldActorShop(runtime, actor, 'sell', request) : { used: false };
    },
    sortInventory: (id, silent = false) => {
      const actor = standingActor(runtime, id);
      return actor ? sortWorldActorInventory(runtime, actor, silent) : null;
    },
    switchPage: (id, direction) => {
      const actor = standingActor(runtime, id);
      return actor ? switchWorldActorEquipmentPage(runtime, actor, direction) : null;
    },
    drop: (id, itemId) => itemAction(runtime, id, itemId, dropActorItem),
    attack: (id, dx, dy) => {
      const actor = standingActor(runtime, id);
      return actor ? attackWithActorWeapons(runtime, actor, dx, dy) : null;
    },
    pickup: (id) => {
      const actor = standingActor(runtime, id);
      return actor ? pickupActorItem(runtime, actor) : null;
    },
    pets: (id) => listPublicWorldPets(runtime, id),
    light: (id) => publicWorldPlayerLight(runtime, id),
    give: (fromId, toId, itemId) => giveWorldItem(runtime, fromId, toId, itemId),
    tradeOffer: (id, request) =>
      offerWorldTrade(runtime, added.get(runtime)?.get(id)?.actor ?? null, request),
    tradeRespond: (id, request) =>
      respondWorldTrade(runtime, added.get(runtime)?.get(id)?.actor ?? null, request),
    trade: (id) => peekWorldTrade(runtime, added.get(runtime)?.get(id)?.actor ?? null),
    list: () => listWorldActors(runtime),
    saveCheckpoint: () => saveHostCheckpoint(runtime, [...(added.get(runtime)?.values() ?? [])]),
    restoreCheckpoint: (serialized) =>
      restoreHostCheckpoint(runtime, serialized, (id, state) => registerWorldActor(runtime, id, state)),
  });
}
