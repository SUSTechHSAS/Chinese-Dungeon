import { HostProtocol } from './host-protocol.js';
import { createHostFeedbackBatch } from './host-feedback-batch.js';
import { createRuntimeStateCapture } from './host-state-projector.js';
import { isDeveloperAction } from '../features/debug/network-commands.js';
import { executeWorldDeveloperAction } from './world-developer.js';
import { createWorldActorsApi } from './world-actors.js';
import { normalizePlayerCreation } from '../features/network/game-setup.js';
import { getLocalActor } from './actor-directory.js';
import { playerBirthName } from '../features/network/player-identity.js';
import { isWorldActor } from './actor-rules.js';
import { peekWorldActorShopInteraction, sweepWorldActorShop } from './world-actor-shop.js';
import { peekWorldActorRepairInteraction, sweepWorldActorRepair } from './world-actor-repair.js';
import { peekWorldActorScrollInteraction } from './world-actor-scroll-interactions.js';
import { sweepWorldActorScrolls } from './world-actor-scrolls.js';
import { peekWorldActorWishInteraction, sweepWorldActorWish } from './world-actor-wishing-well.js';
import { peekWorldActorCleansingInteraction, sweepWorldCleansing } from './world-actor-cleansing-stone.js';
import { peekWorldActorShrineInteraction, sweepWorldShrines } from './world-actor-shrine.js';
import { peekWorldActorAltarInteraction, sweepWorldActorAltars } from './world-actor-altars.js';
import { peekWorldActorWarpGateInteraction, sweepWorldActorWarpGate } from './world-actor-warp-gate.js';
import { ITEM_INTERACTION_TYPES } from '../features/network/item-interaction-state.js';
import { isChallengeStoneConfirmData } from '../features/network/item-interaction-state.js';
import {
  registerWorldSurvivalStoneHost,
  runWorldSurvivalStoneHostTask,
  cancelWorldSurvivalStoneHost,
  peekWorldSurvivalStoneInteraction,
  sweepWorldSurvivalStones,
  retireWorldSurvivalStoneForActor,
} from './world-survival-stone.js';
import {
  cancelWorldHostDialogues,
  currentDialogueSource,
  hasWorldActorDialogue,
  isWorldDialogueBusy,
  peekWorldActorDialogueInteraction,
  sweepWorldDialogues,
} from './world-actor-dialogue.js';
import { registerWorldFeeNpcHost, runWorldFeeNpcHostTask } from './world-actor-fee-npc.js';
import { peekWorldActorFusion } from './world-actor-fusion.js';
import {
  registerWorldUpgradeHost,
  cancelWorldUpgradeHost,
  peekWorldUpgrade,
  retireWorldUpgradeActor,
  sweepWorldUpgrade,
  hasWorldUpgradePhase,
} from './world-actor-upgrade.js';
import {
  registerWorldTeamFloorHost,
  cancelWorldTeamFloorHost,
  requestWorldTeamStairs,
  requestWorldTeamVictoryContinuation,
  settleWorldTeamFloor,
  isWorldTeamFloorBusy,
  hasWorldTeamFloorReward,
  settleWorldTeamFloorReward,
} from './world-team-floor-transition.js';
import { runLocalWorldTurn } from './world-turn.js';
import {
  registerWorldTradeHost,
  cancelWorldTradeHost,
  cancelWorldActorTrade,
  pauseWorldActorTrade,
  peekWorldTrade,
  sweepWorldTrades,
  hasWorldActorTrade,
  isWorldTradeBusy,
  runWorldTradeHostTask,
} from './world-party-trade.js';
import { buildLocalFloorModel } from './floor-model.js';
import { canStep, ITEM } from '../core/floor-model.js';
import { EMOTES, PING_KINDS, sanitizeChat } from '../features/network/party.js';
import { installStagedHostInteractions } from './host-interactions.js';
import {
  peekWorldActorPetInteraction,
  sweepWorldActorPetInteractions,
  cancelWorldActorPetInteractions,
} from './world-actor-pet-interactions.js';
import {
  registerWorldTeamRecoveryHost,
  cancelWorldTeamRecoveryHost,
  runWorldTeamRecoveryHostTask,
  sweepWorldTeamRecovery,
  peekWorldTeamRecovery,
  hasWorldTeamRecovery,
  isWorldTeamRecoveryBusy,
  markWorldTeamRecoveryDirty,
  worldTeamRecoveryNeedsSweep,
  getWorldTeamRecoveryActionEpoch,
  pauseWorldTeamRecoveryActor,
  retireWorldTeamRecoveryActor,
} from './world-team-recovery.js';
import {
  prepareWorldTeamRespawn,
  settleWorldTeamRecoveryInputs,
  commitWorldTeamRespawn,
  getWorldTeamRespawnFailureCode,
} from './world-actor-respawn.js';
import {
  prepareWorldTeamRestart,
  commitWorldTeamRestart,
  getWorldTeamRestartFailureCode,
} from './world-actor-restart.js';
import { isWorldActorDowned, completeWorldActorRespawn } from './world-actors.js';
import { isTeamRecoveryConfirmData } from '../features/network/team-recovery-state.js';
import { isEndingConfirmData } from '../features/network/ending-state.js';
import {
  registerWorldFinalEndingHost,
  cancelWorldFinalEndingHost,
  cancelWorldFinalEndingFloorWork,
  armWorldFinalEnding,
  prepareFinalEndingRespawn,
  hasWorldEnding,
  hasWorldHardcoreDefeat,
  settleWorldHardcoreDefeat,
  isWorldEndingExecutionBusy,
  invalidateWorldEndingActor,
  resetWorldFinalEndingRun,
} from './world-final-ending.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { cancelWorldDungeonGeneration } from './world-dungeon-generation.js';
import { cancelWorldActorPortal, cancelWorldPortals } from './item-portal.js';
import {
  registerWorldSpecialFloorObjectivesHost,
  cancelWorldSpecialFloorObjectivesHost,
  armWorldSpecialFloorObjectives,
  prepareSpecialFloorRespawn,
  hasPendingWorldSpecialFloorObjectivePortals,
  retryWorldSpecialFloorObjectivePortals,
} from './world-special-floor-objectives.js';
import {
  registerWorldBossExitsHost,
  cancelWorldBossExitsHost,
  renewWorldBossExits,
  prepareBossExitRespawn,
  hasPendingWorldBossExit,
  retryWorldBossExits,
} from './world-boss-exits.js';
import { captureWorldExitRetrySpace, clearWorldExitRetrySpace } from './world-exit-retry-space.js';
import {
  requestWorldTeleportPoint,
  cancelWorldTeleportPoints,
  cancelWorldActorTeleportPoint,
} from './world-teleport-points.js';
import { isTeleportPointAction } from '../features/network/teleport-state.js';
import {
  isWorldActorPresent,
  presentWorldActors,
  suspendWorldActorPresence,
  restoreWorldActorPresence,
  findWorldActorReentryPosition,
} from './world-actor-presence.js';
import { retireWorldActorAbsentInput } from './world-actor-departure.js';
import { getWorldTrackingWindAtOwner } from './world-actor-tracking-wind.js';
import { clearMonsterTargetsForActor } from './monster-target-lifecycle.js';

const hosts = new WeakMap();
const resetTokens = new WeakMap();
const runtimeToken = (runtime) => {
  if (!resetTokens.has(runtime)) resetTokens.set(runtime, Symbol('runtime-reset'));
  return resetTokens.get(runtime);
};
const text = (value, max = 256) => typeof value === 'string' && value.length > 0 && value.length <= max;
const itemId = (value) => text(value) && value.startsWith('Symbol(') && value.endsWith(')');
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const unit = (value) => value === -1 || value === 0 || value === 1;
const rejected = (code = 'INVALID') => ({ ok: false, code });
const joinError = (code) => Object.assign(new Error(code), { code });
const fields = Object.freeze({
  move: ['dx', 'dy', 'cooldown', 'steps', 'routeOrigin'],
  wait: ['rest'],
  interact: [],
  selfDestruct: [],
  useItem: ['id', 'mode'],
  developer: ['command', 'flag', 'enabled', 'text', 'x', 'y'],
  teleportPoint: ['command', 'id', 'name'],
  equip: ['id', 'equipped'],
  drop: ['id'],
  sortInventory: ['silent'],
  switchPage: ['dir'],
  buy: ['sessionId', 'offerId'],
  sell: ['sessionId', 'offerId'],
  toggleSwitch: ['switchType', 'id', 'x', 'y', 'floor', 'expectedState'],
  placeItemAction: ['id', 'sessionId', 'floor', 'x', 'y'],
  repairItemAction: ['sessionId', 'offerId'],
  wishingWellTradeAction: ['sessionId'],
  confirmAction: ['action', 'data'],
  finishUpgrade: ['sessionId', 'choiceId'],
  fuseAdd: ['id', 'sessionId', 'revision'],
  fuseRemove: ['index', 'all', 'sessionId', 'revision'],
  fuseExec: ['sessionId', 'revision'],
  useSniper: ['id', 'targetX', 'targetY', 'slot'],
  useTranslocate: ['id', 'targetX', 'targetY', 'slot'],
  ping: ['x', 'y', 'kind'],
  emote: ['emote'],
  chat: ['text'],
  tradeOffer: ['targetId', 'itemIds', 'offerId', 'offerRevision'],
  tradeRespond: ['offerId', 'offerRevision', 'accept'],
});
export const RUNTIME_HOST_ACTION_TYPES = Object.freeze(Object.keys(fields));
const envelope = new Set(['type', 'protocol', 'seq', 'ackRev']);

function validAction(action, size) {
  const allowed = fields[action.type];
  if (!allowed) return false;
  if (Object.keys(action).some((key) => !envelope.has(key) && !allowed.includes(key))) return false;
  const point = () => counter(action.x) && counter(action.y) && action.x < size && action.y < size;
  switch (action.type) {
    case 'developer':
      return isDeveloperAction(action, size);
    case 'move':
      return (
        unit(action.dx) &&
        unit(action.dy) &&
        !!(action.dx || action.dy) &&
        (action.cooldown === undefined || typeof action.cooldown === 'boolean') &&
        (action.steps === undefined ||
          (Number.isSafeInteger(action.steps) && action.steps >= 1 && action.steps <= 512)) &&
        (action.routeOrigin === undefined ||
          (action.steps !== undefined &&
            action.routeOrigin !== null &&
            counter(action.routeOrigin.x) && counter(action.routeOrigin.y) &&
            action.routeOrigin.x < size && action.routeOrigin.y < size))
      );
    case 'wait':
      return action.rest === undefined || typeof action.rest === 'boolean';
    case 'interact':
    case 'selfDestruct':
      return true;
    case 'useItem':
      return (
        itemId(action.id) &&
        (action.mode === undefined || action.mode === 'inventory' || action.mode === 'equipment')
      );
    case 'teleportPoint':
      return isTeleportPointAction(action);
    case 'equip':
      return itemId(action.id) && (action.equipped === undefined || typeof action.equipped === 'boolean');
    case 'drop':
      return itemId(action.id);
    case 'sortInventory':
      return action.silent === undefined || typeof action.silent === 'boolean';
    case 'switchPage':
      return action.dir === -1 || action.dir === 1;
    case 'buy':
    case 'sell':
    case 'repairItemAction':
      return text(action.sessionId) && text(action.offerId, 80);
    case 'wishingWellTradeAction':
      return text(action.sessionId);
    case 'toggleSwitch':
      return (
        point() &&
        itemId(action.id) &&
        Number.isSafeInteger(action.floor) &&
        text(action.switchType, 32) &&
        ['红', '蓝', '绿', '紫'].includes(action.expectedState)
      );
    case 'placeItemAction':
      return point() && itemId(action.id) && text(action.sessionId) && Number.isSafeInteger(action.floor);
    case 'finishUpgrade':
      return text(action.sessionId) && text(action.choiceId);
    case 'confirmAction':
      if (action.action === 'continueAdventure') return isEndingConfirmData(action.data);
      if (action.action === 'challengeStone') return isChallengeStoneConfirmData(action.data);
      return (
        [
          'altar',
          'shrine',
          'cleansingStone',
          'placement',
          'pet',
          'warpGate',
          'shop',
          'repair',
          'wishingWell',
          'scroll',
          'dialogue',
          'feeNpc',
          'teamRecovery',
          'teamRestart',
        ].includes(action.action) &&
        action.data !== null &&
        typeof action.data === 'object' &&
        !Array.isArray(action.data) &&
        text(action.data.sessionId) &&
        (!['teamRecovery', 'teamRestart'].includes(action.action) ||
          isTeamRecoveryConfirmData(action.data)) &&
        (!['dialogue', 'feeNpc'].includes(action.action) ||
          (counter(action.data.stepRevision) &&
            Object.keys(action.data).every((key) =>
              ['sessionId', 'stepRevision', 'choiceId', 'text', 'accept'].includes(key),
            )))
      );
    case 'fuseAdd':
      return itemId(action.id) && text(action.sessionId) && counter(action.revision);
    case 'fuseRemove':
      return (
        text(action.sessionId) &&
        counter(action.revision) &&
        (action.all === true || (counter(action.index) && action.index < 4))
      );
    case 'fuseExec':
      return text(action.sessionId) && counter(action.revision);
    case 'useSniper':
    case 'useTranslocate':
      return (
        counter(action.targetX) &&
        counter(action.targetY) &&
        action.targetX < size &&
        action.targetY < size &&
        itemId(action.id) &&
        (action.slot == null || (counter(action.slot) && action.slot <= 1024))
      );
    case 'ping':
      return point() && (action.kind === undefined || PING_KINDS.includes(action.kind));
    case 'emote':
      return EMOTES.includes(action.emote);
    case 'chat':
      return typeof action.text === 'string' && action.text.length <= 480 && !!sanitizeChat(action.text);
    case 'tradeOffer':
      return (
        text(action.targetId) &&
        Array.isArray(action.itemIds) &&
        (action.itemIds.length > 0 ||
          (text(action.offerId) && counter(action.offerRevision) && action.offerRevision > 0)) &&
        action.itemIds.length <= 20 &&
        action.itemIds.every(itemId) &&
        new Set(action.itemIds).size === action.itemIds.length &&
        ((action.offerId === undefined && action.offerRevision === undefined) ||
          (text(action.offerId) && counter(action.offerRevision) && action.offerRevision > 0))
      );
    case 'tradeRespond':
      return (
        text(action.offerId) &&
        typeof action.accept === 'boolean' &&
        ((counter(action.offerRevision) && action.offerRevision > 0) ||
          (action.accept === false && action.offerRevision === undefined))
      );
    default:
      return false;
  }
}

/** Existing native leaves and owner-bound NPC steps; arbitrary item/floor/self-destruct payloads stay refused. */
export function createRuntimeHost(
  runtime,
  {
    send,
    now = () => runtime.platform.now?.() ?? Date.now(),
    onError = (error) => runtime.platform.console?.warn?.('权威宿主链路失败', error),
    runTask = (task) => task(),
    worldTurnMode = 'native',
    deliveryBoundary = null,
    immediateActionAck = worldTurnMode === 'realtime',
    ...limits
  } = {},
) {
  if (hosts.has(runtime)) throw new Error('A runtime can have only one live authority');
  if (typeof runTask !== 'function') throw new TypeError('A native task scope port must be a function');
  if (runtime.state.network?.联机模式) throw new Error('Cannot host from a connected game client');
  const lifetime = runtimeToken(runtime);
  const partyWalkThrough = worldTurnMode === 'realtime';
  const actors = createWorldActorsApi(runtime),
    connections = new Map(),
    actorConnections = new Map(),
    feedbackTokens = new Map();
  let closed = false;
  const inspect = (id) => (runtime.players.has(id) ? runtime.players.require(id) : null);
  const connected = (id) => actorConnections.has(id);
  let protocol;
  const later = (promise) =>
    promise.catch((error) => {
      try {
        onError(error);
      } catch {}
    });
  const prepareWorkbenches = () => {
    if (hasWorldTeamRecovery(runtime) || hasWorldEnding(runtime) || isWorldEndingExecutionBusy(runtime))
      return;
    for (const id of actorConnections.keys()) {
      const actor = inspect(id);
      if (
        actor &&
        isWorldActorPresent(runtime, actor) &&
        !hasWorldActorTrade(runtime, actor) &&
        !isWorldTradeBusy(runtime) &&
        peekWorldActorFusion(runtime, actor) === null
      )
        actors.fusion(id);
    }
  };
  const retryPendingExits = () => {
    const boss = hasPendingWorldBossExit(runtime),
      objectives = hasPendingWorldSpecialFloorObjectivePortals(runtime, host);
    if (!boss && !objectives) return;
    const space = captureWorldExitRetrySpace(runtime);
    if (boss) retryWorldBossExits(runtime, host, { space });
    if (objectives) retryWorldSpecialFloorObjectivePortals(runtime, host, { space });
  };
  const sweepItemInteractions = () => {
    // These families already maintain bounded pending sets. Sweep once per authority boundary,
    // not once per client and never through a projection reader during a settlement callback.
    sweepWorldCleansing(runtime);
    sweepWorldShrines(runtime);
    sweepWorldActorAltars(runtime);
    for (const id of actorConnections.keys()) {
      const actor = inspect(id);
      if (!actor) continue;
      sweepWorldActorScrolls(runtime, actor);
      sweepWorldActorShop(runtime, actor);
      sweepWorldActorRepair(runtime, actor);
      sweepWorldActorWarpGate(runtime, actor);
      sweepWorldActorWish(runtime, actor);
    }
  };
  const upgradeGrace = new Map();
  const clearUpgradeGrace = (actor) => {
    const pending = upgradeGrace.get(actor);
    if (!pending) return;
    upgradeGrace.delete(actor);
    runtime.platform.clearTimeout(pending.timer);
  };
  const armUpgradeGrace = (actor, pending, delay) => {
    pending.timer = runtime.platform.setTimeout(() => {
      if (closed || upgradeGrace.get(actor) !== pending) return;
      later(host.run(() => {
        if (upgradeGrace.get(actor) !== pending) return;
        upgradeGrace.delete(actor);
        if (!isWorldActorPresent(runtime, actor) && presentWorldActors(runtime).length &&
            peekWorldUpgrade(runtime, actor)?.sessionId === pending.sessionId)
          retireWorldUpgradeActor(runtime, actor);
      }).then((result) => {
        if (result?.code === 'QUEUE_FULL' && !closed && upgradeGrace.get(actor) === pending)
          armUpgradeGrace(actor, pending, 100);
      }));
    }, delay);
  };
  // A short disconnect should not lose a choice. Count the wait only while
  // someone is present, including after the first player resumes a cold save.
  const syncUpgradeGrace = () => {
    if (closed || !hasWorldUpgradePhase(runtime) || !presentWorldActors(runtime).length) {
      for (const actor of upgradeGrace.keys()) clearUpgradeGrace(actor);
      return;
    }
    for (const actor of runtime.players.list()) {
      const offer = !isWorldActorPresent(runtime, actor) && peekWorldUpgrade(runtime, actor);
      if (!offer || offer.selected !== null) {
        clearUpgradeGrace(actor);
        continue;
      }
      if (upgradeGrace.get(actor)?.sessionId === offer.sessionId) continue;
      clearUpgradeGrace(actor);
      const pending = { sessionId: offer.sessionId };
      armUpgradeGrace(actor, pending, 15000);
      upgradeGrace.set(actor, pending);
    }
  };
  const invoke = async (task, { retryExits = true } = {}) => {
    sweepItemInteractions();
    sweepWorldDialogues(runtime);
    sweepWorldActorPetInteractions(runtime);
    sweepWorldUpgrade(runtime);
    sweepWorldTrades(runtime);
    try {
      return await runTask(async () => {
        return runWorldSurvivalStoneHostTask(runtime, host, async () => {
          sweepWorldSurvivalStones(runtime);
          return runWorldTeamRecoveryHostTask(runtime, host, async () => {
            sweepWorldTeamRecovery(runtime);
            try {
              const value = await runWorldTradeHostTask(runtime, host, () =>
                runWorldFeeNpcHostTask(runtime, host, task),
              );
              sweepWorldSurvivalStones(runtime);
              const transition = await settleWorldTeamFloor(runtime, host);
              settleWorldTeamFloorReward(runtime, host);
              // Still in this submitted FIFO task, before its state capture/ACK. Retrying only
              // the exit cannot replay damage/rewards or wait behind the task which owns it.
              if ((typeof retryExits === 'function' ? retryExits(value, transition) : retryExits) && !closed)
                retryPendingExits();
              return transition?.used === false && value?.queued === true ? transition : value;
            } finally {
              sweepItemInteractions();
              sweepWorldDialogues(runtime);
              sweepWorldActorPetInteractions(runtime);
              sweepWorldUpgrade(runtime);
              sweepWorldTrades(runtime);
              sweepWorldSurvivalStones(runtime);
              sweepWorldTeamRecovery(runtime);
            }
          });
        });
      });
    } finally {
      sweepItemInteractions();
      sweepWorldDialogues(runtime);
      sweepWorldActorPetInteractions(runtime);
      sweepWorldUpgrade(runtime);
      sweepWorldTrades(runtime);
      syncUpgradeGrace();
      prepareWorkbenches();
    }
  };
  const interact = (id) => {
    const rescue = actors.rescue(id, { allowSameCell: partyWalkThrough });
    if (rescue !== null) return rescue;
    const stairs = requestWorldTeamStairs(runtime, inspect(id));
    if (stairs !== null && stairs.code !== 'NO_STAIRS') return stairs;
    return actors.interact(id, {
      processTurn: (actor) => {
        if (actor !== inspect(id) || !isWorldActor(runtime, actor)) return false;
        return runLocalWorldTurn(runtime);
      },
    });
  };
  const execute = (id, action, source = {}) => {
    const actor = inspect(id);
    if (!actor || !isWorldActor(runtime, actor)) return rejected('INVALID_ACTOR');
    if (!Object.hasOwn(fields, action.type)) return rejected('UNSUPPORTED_NATIVE_ACTION');
    if (!validAction(action, runtime.state.world.地牢大小)) return rejected('INVALID');
    const social = ['ping', 'emote', 'chat'].includes(action.type);
    const recovery =
      action.type === 'confirmAction' && ['teamRecovery', 'teamRestart'].includes(action.action);
    const continuation = action.type === 'confirmAction' && action.action === 'continueAdventure';
    const survival =
      action.type === 'confirmAction' && action.action === 'challengeStone'
        ? peekWorldSurvivalStoneInteraction(runtime, actor)
        : null;
    if (
      survival?.phase === 'result' &&
      action.data.accept === true &&
      action.data.sessionId === survival.sessionId &&
      action.data.stepRevision === survival.stepRevision
    ) {
      // This exact receipt was already settled. Dismissal grants no gameplay
      // authority, even while downed, recovering, or behind a terminal run page.
      return actors.confirmAction(id, action.action, action.data);
    }
    if (!social && (isWorldEndingExecutionBusy(runtime) || (hasWorldEnding(runtime) && !continuation)))
      return rejected(isWorldEndingExecutionBusy(runtime) ? 'ENDING_BUSY' : 'ENDING_PENDING');
    if (
      !social &&
      !recovery &&
      Object.hasOwn(source, 'admittedEpoch') &&
      source.admittedEpoch !== getWorldFloorEpoch(runtime)
    )
      return rejected('STALE_EXECUTION');
    if (isWorldTeamRecoveryBusy(runtime) || (!social && hasWorldTeamRecovery(runtime) && !recovery))
      return rejected('TEAM_RECOVERY_PENDING');
    if (
      !social &&
      ((Number.isSafeInteger(source.admittedFloor) &&
        source.admittedFloor !== runtime.state.world.当前层数) ||
        (source.minimumFloorRevision > 0 &&
          (!counter(action.ackRev) || action.ackRev < source.minimumFloorRevision)))
    )
      return rejected('STALE_FLOOR');
    if (
      !social &&
      (isWorldTradeBusy(runtime) ||
        (hasWorldActorTrade(runtime, actor) && !['tradeOffer', 'tradeRespond'].includes(action.type)) ||
        isWorldTeamFloorBusy(runtime) ||
        (hasWorldTeamFloorReward(runtime) &&
          !(action.type === 'confirmAction' && action.action === 'dialogue')) ||
        (hasWorldUpgradePhase(runtime) && action.type !== 'finishUpgrade') ||
        isWorldDialogueBusy(runtime) ||
        (hasWorldActorDialogue(runtime, actor) &&
          !(action.type === 'confirmAction' && ['dialogue', 'feeNpc'].includes(action.action))))
    )
      return rejected('BUSY');
    switch (action.type) {
      case 'developer':
        return executeWorldDeveloperAction(runtime, actor, action);
      case 'move':
        if (action.routeOrigin &&
            (action.routeOrigin.x !== actor.position.x || action.routeOrigin.y !== actor.position.y))
          return rejected('ROUTE_ORIGIN_CHANGED');
        return actors.step(id, action.dx, action.dy, {
          maxSteps: action.steps,
          reportFootsteps: true,
          partyWalkThrough,
          ...(worldTurnMode === 'turn-based'
            ? {
                processMovementTurn(selected) {
                  if (selected !== inspect(id) || !isWorldActor(runtime, selected)) return false;
                  return runLocalWorldTurn(runtime);
                },
              }
            : {}),
          processTurn(selected) {
            if (selected !== inspect(id) || !isWorldActor(runtime, selected)) return false;
            return runLocalWorldTurn(runtime);
          },
        });
      case 'wait':
        return actors.wait(id, {
          actor,
          fromRest: action.rest === true,
          processTurn(selected) {
            if (selected !== actor || selected !== inspect(id) || !isWorldActor(runtime, selected))
              return false;
            // Realtime/native rooms keep their ticker. A turn-based WAIT owns
            // exactly this one shared turn, not the MOVE completion branch.
            if (worldTurnMode === 'turn-based') return runLocalWorldTurn(runtime);
          },
        });
      case 'interact':
        return interact(id);
      case 'selfDestruct':
        return actors.selfDestruct(id);
      case 'useItem':
        return actors.use(id, action.id, action.mode);
      case 'teleportPoint':
        return requestWorldTeleportPoint(runtime, actor, action);
      case 'equip': {
        const item = [...actor.inventory.values()].find((entry) => String(entry.唯一标识) === action.id);
        if (item && action.equipped !== undefined && item.已装备 === action.equipped)
          return { used: true, unchanged: true };
        return item
          ? item.已装备
            ? actors.unequip(id, action.id)
            : actors.equip(id, action.id)
          : rejected('NO_ITEM');
      }
      case 'drop':
        return actors.drop(id, action.id);
      case 'sortInventory':
        return actors.sortInventory(id, action.silent ?? false);
      case 'switchPage':
        return actors.switchPage(id, action.dir);
      case 'buy':
      case 'sell':
        return actors[action.type](id, action);
      case 'toggleSwitch':
        return actors.toggleSwitch(id, action);
      case 'placeItemAction':
        return actors.place(id, action);
      case 'repairItemAction':
        return actors.repair(id, action);
      case 'wishingWellTradeAction':
        return actors.wish(id, action);
      case 'confirmAction':
        return actors.confirmAction(id, action.action, action.data);
      case 'finishUpgrade':
        return actors.finishUpgrade(id, action);
      case 'fuseAdd':
      case 'fuseRemove':
      case 'fuseExec':
        return actors[action.type](id, action);
      case 'useSniper':
        return actors.useSniper(id, action.id, action.targetX, action.targetY);
      case 'useTranslocate':
        return actors.useTranslocate(id, action.id, action.targetX, action.targetY, worldTurnMode === 'realtime');
      case 'ping':
        later(
          protocol.broadcast(
            'ping',
            { id, x: action.x, y: action.y, kind: action.kind ?? 'look' },
            { excludeActorId: id },
          ),
        );
        return true;
      case 'emote':
        later(protocol.broadcast('emote', { id, 名称: id, emote: action.emote }, { excludeActorId: id }));
        return true;
      case 'chat':
        later(protocol.broadcast('chat', { id, 名称: id, text: sanitizeChat(action.text) }));
        return true;
      case 'tradeOffer':
        return actors.tradeOffer(id, action);
      case 'tradeRespond':
        return actors.tradeRespond(id, action);
      default:
        return rejected('UNSUPPORTED_NATIVE_ACTION');
    }
  };
  const executeNative = async (id, action, source) => {
    const result = await invoke(
      async () => {
        return await execute(id, action, source);
      },
      { retryExits: !['chat', 'ping', 'emote'].includes(action.type) },
    );
    if (result?.unsupported) return rejected('UNSUPPORTED_NATIVE_ACTION');
    if (result?.busy) return rejected('BUSY');
    if (
      result &&
      ['equipped', 'unequipped', 'dropped', 'picked', 'attacked', 'sorted', 'switched'].some(
        (key) => result[key] === false,
      )
    )
      return rejected('REJECTED');
    return result;
  };
  const captureState = createRuntimeStateCapture(runtime);
  protocol = new HostProtocol({
    send,
    now,
    onError,
    deliveryBoundary,
    immediateActionAck,
    coalesceMoves: worldTurnMode === 'realtime',
    // Leave time for simultaneous inputs to share one native capture and fan-out.
    movePublicationInterval: worldTurnMode === 'realtime' && deliveryBoundary !== null ? 32 : 0,
    ...limits,
    partyWalkThrough,
    capture: (ids) => {
      sweepItemInteractions();
      sweepWorldDialogues(runtime);
      sweepWorldActorPetInteractions(runtime);
      sweepWorldUpgrade(runtime);
      sweepWorldTrades(runtime);
      return captureState(ids);
    },
    readCurrentDialogue: (id) => peekWorldActorDialogueInteraction(runtime, inspect(id)),
    readCurrentUpgrade: (id) => peekWorldUpgrade(runtime, inspect(id)),
    readCurrentTrade: (id) => peekWorldTrade(runtime, inspect(id)),
    readCurrentTeamRecovery: (id) => peekWorldTeamRecovery(runtime, inspect(id)),
    readCurrentPet: (id, options) => peekWorldActorPetInteraction(runtime, inspect(id), options),
    readCurrentItemInteractions: (id) => {
      const actor = inspect(id);
      return [
        peekWorldActorScrollInteraction(runtime, actor),
        peekWorldActorShopInteraction(runtime, actor),
        peekWorldActorRepairInteraction(runtime, actor),
        peekWorldActorWarpGateInteraction(runtime, actor),
        peekWorldActorWishInteraction(runtime, actor),
        peekWorldActorCleansingInteraction(runtime, actor),
        peekWorldActorShrineInteraction(runtime, actor),
        peekWorldActorAltarInteraction(runtime, actor),
        peekWorldSurvivalStoneInteraction(runtime, actor),
      ].filter((view) => view !== null);
    },
    readActionEpoch: () => getWorldTeamRecoveryActionEpoch(runtime),
    readWorldEpoch: () => getWorldFloorEpoch(runtime),
    execute: executeNative,
  });
  const feedback = createHostFeedbackBatch({
    protocol,
    onError,
    getRecipient(id) {
      const connection = actorConnections.get(id),
        actor = inspect(id);
      return !closed &&
        actorConnections.has(id) &&
        connections.get(connection) === id &&
        actor &&
        isWorldActor(runtime, actor) &&
        protocol.isActorReady(id)
        ? (feedbackTokens.get(connection) ?? null)
        : null;
    },
  });
  let recoverySweepQueued = false;
  const queueRecoverySweep = () => {
    if (recoverySweepQueued || closed) return;
    recoverySweepQueued = true;
    // Damage callbacks only enqueue. One bounded pending sweep covers a whole down burst.
    later(
      host
        .run(() => undefined)
        .then(async (result) => {
          if (result?.ok === false && !closed) await protocol.idle();
        })
        .finally(() => {
          recoverySweepQueued = false;
          if (!closed && worldTeamRecoveryNeedsSweep(runtime)) queueRecoverySweep();
        }),
    );
  };
  const off = [
    runtime.events.on('team:arrived', () => {
      clearWorldExitRetrySpace(runtime);
      armWorldSpecialFloorObjectives(runtime, host);
      renewWorldBossExits(runtime, host);
    }),
    runtime.events.on('actor:interaction', ({ id, data }) => {
      if (!connected(id) || !data) return;
      if (data.type === 'pet') {
        protocol.markPetInteraction(id);
        return;
      }
      if (ITEM_INTERACTION_TYPES.includes(data.type)) {
        if (data.type !== 'scroll' || data.closed === true || ['enchant', 'master'].includes(data.kind))
          protocol.markItemInteraction(id);
        return;
      }
      // Dialogue steps/closure are committed with state and ACK, never a second FIFO slot.
      if (
        data.type === 'dialogue' ||
        data.type === 'feeNpc' ||
        data.type === 'upgrade' ||
        data.type === 'trade' ||
        data.type === 'teamRecovery' ||
        data.type === 'teamRestart'
      )
        return;
      const event =
        data.type === 'upgrade'
          ? 'startUpgradePhase'
          : data.type === 'placement'
            ? 'startPlacement'
            : 'openUI';
      later(protocol.notify(id, event, data));
    }),
    runtime.events.on(
      'actor:notification',
      ({ id, message, content, level = '信息', type, force, sticky, duration }) => {
        const value = message ?? content;
        if (connected(id) && typeof value === 'string')
          feedback.enqueue(id, 'notification', {
            content: value,
            type: type ?? level,
            ...(typeof force === 'boolean' || typeof sticky === 'boolean'
              ? { force: typeof force === 'boolean' ? force : sticky }
              : {}),
            ...(duration !== undefined ? { duration } : {}),
          });
      },
    ),
    runtime.events.on('actor:logging', ({ id, content, type = '信息' }) => {
      if (connected(id) && typeof content === 'string') feedback.enqueue(id, 'logging', { content, type });
    }),
    runtime.events.on('actor:down', ({ id }) => {
      invalidateWorldEndingActor(runtime, inspect(id));
      markWorldTeamRecoveryDirty(runtime);
      queueRecoverySweep();
    }),
    runtime.events.on('actor:recovery-request', () => queueRecoverySweep()),
    runtime.players.onRemove((actor) => {
      clearUpgradeGrace(actor);
      retireWorldSurvivalStoneForActor(runtime, actor, 'removed');
      invalidateWorldEndingActor(runtime, actor, true);
      retireWorldTeamRecoveryActor(runtime, actor);
      for (const [connection, id] of connections)
        if (id === actor.id) {
          connections.delete(connection);
          actorConnections.delete(id);
          feedbackTokens.delete(connection);
          protocol.detach(connection);
        }
    }),
  ];
  const host = Object.freeze({
    protocol,
    get closed() {
      return closed;
    },
    get revision() {
      return protocol.revision;
    },
    get size() {
      return protocol.size;
    },
    get statistics() {
      return {
        ...protocol.statistics,
        endingActive: hasWorldEnding(runtime),
        endingBusy: isWorldEndingExecutionBusy(runtime),
      };
    },
    attach(connection, { actorId }) {
      const actor = inspect(actorId);
      if (closed || !actor || actor === getLocalActor(runtime) || !isWorldActor(runtime, actor))
        throw new TypeError('Attach requires a live extra native actor selected by the trusted host');
      if (connections.has(connection) || actorConnections.has(actorId))
        throw new Error('Native identity already attached');
      actors.fusion(actorId); // Deliberate one-time workbench bootstrap, never a serialization getter.
      connections.set(connection, actorId);
      actorConnections.set(actorId, connection);
      feedbackTokens.set(connection, Symbol('native-feedback-connection'));
      try {
        protocol.attach(connection, { actorId });
        restoreWorldActorPresence(runtime, actor);
      } catch (error) {
        suspendWorldActorPresence(runtime, actor);
        connections.delete(connection);
        actorConnections.delete(actorId);
        feedbackTokens.delete(connection);
        throw error;
      }
      return actorId;
    },
    /** Birth-only adoption of already hydrated native bodies. No spawn, name change or workbench. */
    adoptRestoredSessions(saved, bindings) {
      if (closed || connections.size || actorConnections.size || !Array.isArray(bindings))
        throw joinError('RECOVERY_NOT_FRESH');
      const bodies = bindings.map(({ actorId, connection }) => {
        const actor = inspect(actorId);
        if (!text(connection) || !actor || actor === getLocalActor(runtime) || !isWorldActor(runtime, actor))
          throw joinError('RECOVERY_BODY_MISMATCH');
        return { actor, connection };
      });
      if (
        bodies.length !== runtime.players.list().length ||
        new Set(bodies.map(({ actor }) => actor)).size !== bodies.length
      )
        throw joinError('RECOVERY_BODY_MISMATCH');
      protocol.hydrateLedger(saved, bindings);
      for (const { actor, connection } of bodies) {
        suspendWorldActorPresence(runtime, actor);
        connections.set(connection, actor.id);
        actorConnections.set(actor.id, connection);
        feedbackTokens.set(connection, Symbol('native-feedback-connection'));
      }
      return bodies.length;
    },
    detach(connection) {
      const id = connections.get(connection);
      const departing = inspect(id);
      suspendWorldActorPresence(runtime, departing);
      if (departing) clearMonsterTargetsForActor(runtime, departing);
      retireWorldSurvivalStoneForActor(runtime, inspect(id), 'removed');
      invalidateWorldEndingActor(runtime, inspect(id));
      cancelWorldActorPortal(runtime, inspect(id));
      retireWorldTeamRecoveryActor(runtime, inspect(id));
      connections.delete(connection);
      actorConnections.delete(id);
      feedbackTokens.delete(connection);
      cancelWorldActorTrade(runtime, inspect(id), 'peer-left');
      return protocol.detach(connection);
    },
    sessionState(connection) {
      if (closed || hosts.get(runtime) !== host || resetTokens.get(runtime) !== lifetime) return null;
      const id = connections.get(connection),
        actor = inspect(id);
      if (!actor || actorConnections.get(id) !== connection || !isWorldActor(runtime, actor)) return null;
      const state = protocol.sessionState(connection);
      return state?.playerId === actor.id ? state : null;
    },
    suspend(connection) {
      const state = host.sessionState(connection);
      if (!state || !protocol.suspend(connection)) return false;
      const actor = inspect(state.playerId);
      suspendWorldActorPresence(runtime, actor);
      clearMonsterTargetsForActor(runtime, actor);
      feedbackTokens.set(connection, Symbol('native-feedback-connection'));
      cancelWorldActorPortal(runtime, inspect(state.playerId));
      cancelWorldActorTeleportPoint(runtime, actor);
      pauseWorldActorTrade(runtime, actor);
      pauseWorldTeamRecoveryActor(runtime, actor);
      invalidateWorldEndingActor(runtime, actor);
      // The single queued cleanup below publishes all departure changes together. A flapping
      // peer must not enqueue several identical whole-floor captures ahead of healthy inputs.
      later(
        host.run(() => {
          if (
            host.sessionState(connection)?.playerId !== state.playerId ||
            inspect(state.playerId) !== actor ||
            isWorldActorPresent(runtime, actor)
          )
            return false;
          retireWorldActorAbsentInput(runtime, actor, { suspended: true });
          markWorldTeamRecoveryDirty(runtime);
          return true;
        }),
      );
      return true;
    },
    cancelOutput(connection) {
      const result = protocol.cancelOutput(connection);
      if (result && connections.has(connection))
        feedbackTokens.set(connection, Symbol('native-feedback-connection'));
      return result;
    },
    resume(connection) {
      const state = host.sessionState(connection);
      if (!state) return Promise.resolve(rejected('GONE'));
      const actor = inspect(state.playerId);
      const resumeToken = Symbol('native-feedback-connection');
      feedbackTokens.set(connection, resumeToken);
      const stillCurrent = () =>
        feedbackTokens.get(connection) === resumeToken &&
        host.sessionState(connection)?.playerId === state.playerId &&
        inspect(state.playerId) === actor;
      const retireFailedPresence = () => {
        if (!stillCurrent()) return;
        suspendWorldActorPresence(runtime, actor);
        clearMonsterTargetsForActor(runtime, actor);
        protocol.suspend(connection);
        markWorldTeamRecoveryDirty(runtime);
        later(
          host.run(() => {
            if (!stillCurrent() || isWorldActorPresent(runtime, actor)) return false;
            pauseWorldActorTrade(runtime, actor);
            retireWorldActorAbsentInput(runtime, actor, { suspended: true });
            markWorldTeamRecoveryDirty(runtime);
            return true;
          }),
        );
      };
      pauseWorldTeamRecoveryActor(runtime, actor);
      invalidateWorldEndingActor(runtime, actor);
      // Reentry and the resulting recovery sweep finish on resume's existing FIFO before an
      // offered capability can synchronously/reentrantly queue the first resumed snapshot.
      return protocol
        .resume(connection, () =>
          invoke(
            () => {
              if (!stillCurrent() || protocol.isActorSuspended(actor.id)) return rejected('GONE');
              const position = findWorldActorReentryPosition(runtime, actor, {
                partyWalkThrough,
                sharedHead: getWorldTrackingWindAtOwner(runtime, actor),
                dialogueSource: currentDialogueSource(runtime, actor),
              });
              if (!position) return rejected('RESUME_POSITION_BLOCKED');
              clearMonsterTargetsForActor(runtime, actor);
              Object.assign(actor.position, position);
              restoreWorldActorPresence(runtime, actor);
              markWorldTeamRecoveryDirty(runtime);
              return { ok: true };
            },
            { retryExits: false },
          ).then((result) =>
            stillCurrent() && !protocol.isActorSuspended(actor.id) ? result : rejected('GONE'),
          ),
        )
        .then((result) => {
          if (!stillCurrent()) return rejected('GONE');
          if (result?.ok !== true) retireFailedPresence();
          return result;
        })
        .catch((error) => {
          retireFailedPresence();
          throw error;
        });
    },
    message: (connection, event, data) => protocol.message(connection, event, data),
    publish: () => protocol.publish(),
    idle: () => feedback.idle(),
    run: (task) => protocol.run(() => invoke(task)),
    dispatch: (type, payload, metadata) =>
      protocol.run(() => invoke(() => runtime.commands.execute(type, payload, metadata))),
    tick: () =>
      protocol.run(() =>
        invoke(
          () => {
            return presentWorldActors(runtime).length &&
              !hasWorldTeamRecovery(runtime) &&
              !hasWorldEnding(runtime) &&
              !isWorldEndingExecutionBusy(runtime)
              ? runLocalWorldTurn(runtime)
              : false;
          },
          { retryExits: (value, transition) => value !== false || transition?.transitioned === true },
        ),
      ),
    dispose() {
      if (closed) return;
      closed = true;
      for (const actor of upgradeGrace.keys()) clearUpgradeGrace(actor);
      feedback.close();
      cancelWorldDungeonGeneration(runtime, host);
      cancelWorldPortals(runtime);
      cancelWorldTeleportPoints(runtime);
      cancelWorldFinalEndingHost(runtime, host);
      cancelWorldSpecialFloorObjectivesHost(runtime, host);
      cancelWorldBossExitsHost(runtime, host);
      clearWorldExitRetrySpace(runtime);
      cancelWorldHostDialogues(runtime, host);
      cancelWorldActorPetInteractions(runtime);
      cancelWorldUpgradeHost(runtime, host);
      cancelWorldTeamFloorHost(runtime, host);
      cancelWorldTradeHost(runtime, host);
      cancelWorldTeamRecoveryHost(runtime, host);
      cancelWorldSurvivalStoneHost(runtime, host);
      for (const stop of off) stop();
      connections.clear();
      actorConnections.clear();
      feedbackTokens.clear();
      protocol.dispose();
      // A disposed but still-running old executor may not share its runtime with a new authority.
      void host.idle().then(() => {
        if (hosts.get(runtime) === host) hosts.delete(runtime);
      });
    },
  });
  hosts.set(runtime, host);
  registerWorldSpecialFloorObjectivesHost(runtime, host);
  registerWorldBossExitsHost(runtime, host);
  registerWorldFeeNpcHost(runtime, host, { ready: (id) => protocol.isActorReady(id) });
  registerWorldSurvivalStoneHost(runtime, host, { ready: (id) => protocol.isActorReady(id) });
  registerWorldUpgradeHost(runtime, host);
  registerWorldTeamFloorHost(runtime, host, onError);
  registerWorldFinalEndingHost(runtime, host, {
    ready: (id) => protocol.isActorReady(id),
    isDowned: (actor) => isWorldActorDowned(runtime, actor),
    continue: async (actor, token) => {
      // The current executor already owns the FIFO. Never enqueue and await ourselves.
      const request = requestWorldTeamVictoryContinuation(runtime, host, actor, token);
      return request?.queued === true ? settleWorldTeamFloor(runtime, host) : request;
    },
    onFatal: (error) => {
      try {
        onError(error);
      } finally {
        host.dispose();
      }
    },
  });
  registerWorldTradeHost(runtime, host, {
    now,
    ready: (id) => protocol.isActorReady(id),
    enqueue: (task) => host.run(task),
    onError,
    onFatal: () => host.dispose(),
  });
  registerWorldTeamRecoveryHost(runtime, host, {
    ready: (id) => protocol.isActorReady(id),
    hasTerminalRun: () => hasWorldHardcoreDefeat(runtime),
    endRun: (cohort) => settleWorldHardcoreDefeat(runtime, host, cohort),
    isDowned: (actor) => isWorldActorDowned(runtime, actor),
    settleInputs: (cohort) => settleWorldTeamRecoveryInputs(runtime, cohort),
    prepare: (cohort, kind) =>
      (kind === 'teamRestart' ? prepareWorldTeamRestart : prepareWorldTeamRespawn)(runtime, cohort, {
        // Retained away identities join a trusted team reset, never the real-death detector.
        isDowned: (actor) => !isWorldActorPresent(runtime, actor) || isWorldActorDowned(runtime, actor),
        current: () => !host.closed && hosts.get(runtime) === host,
      }),
    commit: async (plan, kind) => {
      let renewals;
      if (kind !== 'teamRestart') {
        // These checks are read-only. A rejected callback here can be retried
        // without replaying any reward, RNG draw or player reset.
        try {
          renewals = [
            prepareSpecialFloorRespawn(runtime, host),
            prepareBossExitRespawn(runtime, host),
            prepareFinalEndingRespawn(runtime, host),
          ];
        } catch (error) {
          return { respawned: false, committed: false, code: error?.code ?? 'TEAM_RESPAWN_INVALID_FLOOR' };
        }
      }
      const result = await (kind === 'teamRestart' ? commitWorldTeamRestart : commitWorldTeamRespawn)(
        runtime,
        plan,
      );
      if (result?.respawned === true) {
        // Both policies rotate the floor epoch. A same-floor respawn keeps the
        // earned exits and objectives, but must retire pre-death callbacks.
        clearWorldExitRetrySpace(runtime);
        if (result.restarted === true) {
          resetWorldFinalEndingRun(runtime, host);
          armWorldSpecialFloorObjectives(runtime, host);
          renewWorldBossExits(runtime, host);
          armWorldFinalEnding(runtime, host);
        } else {
          for (const renew of renewals) renew?.();
        }
      }
      return result;
    },
    failureCode: (kind) =>
      (kind === 'teamRestart' ? getWorldTeamRestartFailureCode : getWorldTeamRespawnFailureCode)(runtime),
    complete: (cohort) => completeWorldActorRespawn(runtime, cohort),
    onError,
    onFatal: () => host.dispose(),
  });
  // Birth-only, silent import. Ledger/body adoption and the first capture come
  // afterwards; no empty-authority snapshot may replace a staged pending graph.
  // Register teardown BEFORE fallible imports, so a rejected disposable candidate
  // also closes its protocol and any partially installed authorities/timers.
  runtime.onDispose(() => host.dispose());
  const restoredInteractions = installStagedHostInteractions(runtime, host);
  armWorldFinalEnding(runtime, host, restoredInteractions);
  return host;
}

function freeSpawn(runtime) {
  const world = runtime.state.world,
    size = world.地牢大小;
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 512 ||
    world.地牢.length !== size ||
    !world.地牢.every((row) => Array.isArray(row) && row.length === size && row.every(Boolean))
  )
    return null;
  const model = buildLocalFloorModel(runtime);
  const customMap = runtime.state.game.联机自制地图;
  const cohort = presentWorldActors(runtime),
    inside = (point) => counter(point?.x) && counter(point?.y) && point.x < size && point.y < size,
    body = cohort.find((actor) => isWorldActor(runtime, actor) && inside(actor.spawnPosition)),
    standing = cohort.find((actor) => isWorldActor(runtime, actor) && inside(actor.position));
  const occupied = new Set(cohort.map((actor) => actor.position.y * size + actor.position.x));
  const switches = { redBlue: world.红蓝开关状态, greenPurple: world.绿紫开关状态 };
  const available = (x, y) => {
    const index = y * size + x;
    return (
      !model.blocked[index] &&
      (model.item[index] === ITEM.NONE || (customMap && model.item[index] === ITEM.OTHER)) &&
      !occupied.has(index) &&
      !world.地牢[y][x].关联怪物 &&
      canStep(model, switches, x, y, x, y)
    );
  };
  let start = body?.spawnPosition ?? standing?.position ?? null;
  if (!start && cohort.length === 0 && customMap) {
    const authored = world.所有地牢层.get(world.当前层数)?.玩家初始位置;
    if (inside(authored)) start = authored;
  }
  if (!start && cohort.length === 0) {
    // An empty cohort can follow a restart, expiry or departure, not just birth.
    // Room zero keeps ordinary first-join locality without reading observer state.
    const roomOrigin = (room) => {
      if (
        ![room?.x, room?.y, room?.w, room?.h].every(Number.isSafeInteger) ||
        room.x < 0 ||
        room.y < 0 ||
        room.w < 1 ||
        room.h < 1 ||
        room.x + room.w > size ||
        room.y + room.h > size
      )
        return null;
      return { x: room.x + Math.floor(room.w / 2), y: room.y + Math.floor(room.h / 2) };
    };
    const rooms = world.房间列表;
    if (Array.isArray(rooms) && rooms.length <= size * size) {
      start = roomOrigin(rooms.find((room) => room?.id === 0));
      if (!start)
        for (const room of rooms) {
          start = roomOrigin(room);
          if (start) break;
        }
    }
    if (!start)
      for (let y = 0; y < size && !start; y++)
        for (let x = 0; x < size; x++)
          if (available(x, y)) {
            start = { x, y };
            break;
          }
  }
  if (!start || !inside(start)) return null;
  const seen = new Uint8Array(size * size),
    queue = new Uint32Array(size * size);
  let length = 1;
  queue[0] = start.y * size + start.x;
  seen[queue[0]] = 1;
  for (let head = 0; head < length; head++) {
    const index = queue[head],
      x = index % size,
      y = Math.floor(index / size);
    if (available(x, y)) return { x, y };
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]) {
      const nx = x + dx,
        ny = y + dy,
        next = ny * size + nx;
      if (
        nx < 0 ||
        ny < 0 ||
        nx >= size ||
        ny >= size ||
        seen[next] ||
        !canStep(model, switches, x, y, nx, ny)
      )
        continue;
      seen[next] = 1;
      queue[length++] = next;
    }
  }
  // With no existing body to anchor admission, a full/isolated origin must not
  // hide another legal cell on the same current floor. This scan is still bounded.
  if (cohort.length === 0)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (available(x, y)) return { x, y };
  return null;
}

/** Socket-server roomFactory adapter for an ALREADY INITIALIZED native runtime/platform. */
export function createRuntimeRoom(
  runtime,
  { disposeRuntimeOnClose = false, automaticTurns = false, turnMode = 'native', ...options } = {},
) {
  if (!['native', 'realtime', 'turn-based'].includes(turnMode))
    throw new TypeError('Invalid native room turn mode');
  const host = createRuntimeHost(runtime, { ...options, worldTurnMode: turnMode }),
    actors = createWorldActorsApi(runtime);
  const clients = new Map(),
    joining = new Map(),
    retryRemoval = new Set();
  const lifetime = runtimeToken(runtime);
  const maxClients = options.maxClients ?? 64;
  const now = () => runtime.platform.now?.() ?? Date.now();
  const turnDue = () => {
    if (!clients.size) return false;
    if (
      hasWorldUpgradePhase(runtime) ||
      isWorldTeamFloorBusy(runtime) ||
      hasWorldTeamFloorReward(runtime) ||
      hasWorldTeamRecovery(runtime) ||
      hasWorldEnding(runtime) ||
      isWorldEndingExecutionBusy(runtime)
    )
      return false;
    if (turnMode === 'turn-based') return false;
    if (!automaticTurns) return true;
    const game = runtime.state.game;
    return (
      ['游戏中', '图鉴', '编辑器游玩'].includes(game.游戏状态) &&
      (turnMode === 'realtime' || runtime.state.render.切换动画) &&
      now() - game.上次自动回合时间 >= game.自动回合间隔
    );
  };
  let closed = false,
    closing = null;
  const isClosed = () => closed || host.closed;
  const current = (actor) =>
    !!actor && runtime.players.has(actor.id) && runtime.players.require(actor.id) === actor;
  const sessionActor = (connection) => {
    const actor = clients.get(connection);
    return !isClosed() &&
      resetTokens.get(runtime) === lifetime &&
      current(actor) &&
      isWorldActor(runtime, actor)
      ? actor
      : null;
  };
  const remove = (actor) => {
    if (!current(actor)) {
      retryRemoval.delete(actor);
      return false;
    }
    retryRemoval.add(actor);
    try {
      return actors.remove(actor.id);
    } finally {
      if (!current(actor)) retryRemoval.delete(actor);
    }
  };
  const retire = async (actor) => {
    if (!actor) return false;
    // Keep pending bodies reachable even if disposal drops their not-yet-started queue tasks.
    retryRemoval.add(actor);
    if (isClosed()) {
      await host.idle();
      return remove(actor);
    }
    try {
      const result = await host.run(() => remove(actor));
      if (isClosed() && retryRemoval.has(actor)) {
        await host.idle();
        return remove(actor);
      }
      return result;
    } catch (error) {
      if (isClosed() && retryRemoval.has(actor)) {
        await host.idle();
        remove(actor);
      }
      throw error;
    }
  };
  return Object.freeze({
    get closed() {
      return isClosed();
    },
    get size() {
      return clients.size;
    },
    get revision() {
      return host.revision;
    },
    get stats() {
      return {
        ...host.statistics,
        nativeActors: runtime.players.list().length,
        pendingRemoval: retryRemoval.size,
        closed: isClosed(),
      };
    },
    adoptRestoredSessions(saved, bindings) {
      if (isClosed() || clients.size || joining.size || retryRemoval.size || !Array.isArray(bindings))
        throw joinError('RECOVERY_NOT_FRESH');
      const bodies = bindings.map(({ connection, actorId }) => ({
        connection,
        actor: runtime.players.require(actorId),
      }));
      host.adoptRestoredSessions(saved, bindings);
      for (const { connection, actor } of bodies) clients.set(connection, actor);
      return bodies.length;
    },
    /** After restored-session expiry, before timers/new joins: establish any all-down quorum. */
    activateTeamRecovery() {
      if (isClosed()) return Promise.reject(joinError('ROOM_CLOSED'));
      return host.run(() => sweepWorldTeamRecovery(runtime));
    },
    captureCheckpoint() {
      if (isClosed()) return Promise.reject(joinError('ROOM_CLOSED'));
      return host.protocol.captureHold(() => {
        if (isClosed() || joining.size || retryRemoval.size || clients.size !== host.size)
          throw joinError('CHECKPOINT_UNSETTLED');
        const bindings = [...clients].map(([connection, actor]) => {
          if (sessionActor(connection) !== actor || host.sessionState(connection)?.playerId !== actor.id)
            throw joinError('RECOVERY_BODY_MISMATCH');
          return { connection, actorId: actor.id };
        });
        const world = actors.saveCheckpoint(),
          ledger = host.protocol.exportLedger();
        return { world, ledger, bindings };
      });
    },
    sessionState(connection) {
      const actor = sessionActor(connection);
      if (!actor) return null;
      const state = host.sessionState(connection);
      return state?.playerId === actor.id ? state : null;
    },
    suspend(connection) {
      return sessionActor(connection) !== null && host.suspend(connection);
    },
    // Reserved internal transport cancellation must not wait behind a held native task.
    cancelOutput: (connection) => host.cancelOutput(connection),
    resume(connection) {
      const actor = sessionActor(connection);
      if (!actor) return Promise.resolve(rejected('GONE'));
      return host
        .resume(connection)
        .then((result) => (sessionActor(connection) === actor ? result : rejected('GONE')));
    },
    connect(connection, requestedName = '', creationOptions = {}) {
      if (isClosed()) return Promise.reject(joinError('ROOM_CLOSED'));
      let creation;
      try {
        creation = normalizePlayerCreation(creationOptions);
      } catch (error) {
        return Promise.reject(error);
      }
      if (hasWorldTeamRecovery(runtime)) return Promise.reject(joinError('TEAM_RECOVERY_PENDING'));
      if (hasWorldEnding(runtime) || isWorldEndingExecutionBusy(runtime))
        return Promise.reject(joinError('ENDING_PENDING'));
      if (joining.has(connection) || clients.has(connection))
        return Promise.reject(joinError('DUPLICATE_CONNECTION'));
      // A completed birth is already in clients before its promise's finally
      // removes joining. Count that connection once, even for concurrent callers.
      let pendingBirths = 0;
      for (const joiningConnection of joining.keys()) if (!clients.has(joiningConnection)) pendingBirths++;
      if (pendingBirths + clients.size >= maxClients) return Promise.reject(joinError('ROOM_FULL'));
      const token = { active: true, actor: null };
      joining.set(connection, token);
      return host
        .run(() => {
          if (isClosed() || !token.active || joining.get(connection) !== token) return null;
          sweepWorldTeamRecovery(runtime);
          if (hasWorldTeamRecovery(runtime)) throw joinError('TEAM_RECOVERY_PENDING');
          if (hasWorldEnding(runtime) || isWorldEndingExecutionBusy(runtime))
            throw joinError('ENDING_PENDING');
          const bodies = runtime.players.list().length - (runtime.players.localIsObserver ? 0 : 1);
          if (bodies >= maxClients) throw joinError('ROOM_FULL');
          const spawn = freeSpawn(runtime);
          if (!spawn) throw joinError('NO_SPAWN');
          const base = playerBirthName(requestedName) || '玩家';
          let id = base,
            suffix = 1;
          while (runtime.players.has(id)) id = `${base}#${++suffix}`;
          if (!actors.add(id, { ...spawn, profession: creation.profession })) throw joinError('ACTOR_BUSY');
          const actor = (token.actor = runtime.players.require(id));
          actor.spawnPosition = { ...spawn };
          try {
            host.attach(connection, { actorId: id });
            if (runtime.state.game.联机自制地图) {
              // The observer never lands. Authored spawn pickups, terrain and forced dialogue belong to this body.
              runtime.rules.turns.处理玩家着陆效果.call(undefined, spawn.x, spawn.y, spawn.x, spawn.y, actor);
            }
          } catch (error) {
            host.detach(connection);
            remove(actor);
            throw error;
          }
          if (isClosed() || !token.active || joining.get(connection) !== token) {
            if (current(actor)) host.detach(connection);
            remove(actor);
            return null;
          }
          clients.set(connection, actor);
          return id;
        })
        .then(async (id) => {
          if (!isClosed() && token.active && joining.get(connection) === token && current(token.actor))
            return id;
          if (clients.get(connection) === token.actor) {
            clients.delete(connection);
            if (current(token.actor)) host.detach(connection);
          }
          if (token.actor) await retire(token.actor);
          return null;
        })
        .finally(() => {
          if (joining.get(connection) === token) joining.delete(connection);
        });
    },
    disconnect(connection) {
      const token = joining.get(connection),
        actor = clients.get(connection) ?? token?.actor;
      if (token) {
        token.active = false;
        joining.delete(connection);
      }
      clients.delete(connection);
      if (current(actor)) host.detach(connection);
      return retire(actor);
    },
    message: (connection, event, data) =>
      isClosed() ? Promise.resolve(false) : host.message(connection, event, data),
    tick: () =>
      isClosed() || (!retryRemoval.size && !turnDue())
        ? Promise.resolve(false)
        : host.run(() => {
            for (const actor of [...retryRemoval]) remove(actor);
            if (!turnDue()) return false;
            const time = now();
            const result = runLocalWorldTurn(runtime);
            if (automaticTurns) runtime.state.game.上次自动回合时间 = time;
            return result;
          }),
    idle: () => host.idle(),
    close() {
      if (closing) return closing;
      closed = true;
      const bodies = new Set([
        ...clients.values(),
        ...retryRemoval,
        ...[...joining.values()].map((token) => token.actor).filter(Boolean),
      ]);
      for (const token of joining.values()) token.active = false;
      joining.clear();
      for (const [connection, actor] of clients) if (current(actor)) host.detach(connection);
      clients.clear();
      for (const actor of bodies) retryRemoval.add(actor);
      host.dispose();
      closing = host
        .idle()
        .then(() => {
          let failure;
          for (const actor of bodies) {
            try {
              remove(actor);
            } catch (error) {
              failure ??= error;
            }
          }
          if (failure) throw failure;
        })
        .finally(() => {
          const activeHost = hosts.get(runtime);
          if (
            disposeRuntimeOnClose &&
            resetTokens.get(runtime) === lifetime &&
            (!activeHost || activeHost === host)
          )
            runtime.dispose();
        });
      return closing;
    },
  });
}

/** Install a lazy production host surface; normal single-player/network clients remain unchanged. */
export function installRuntimeHost(runtime) {
  runtimeToken(runtime);
  runtime.createHost = (options) => createRuntimeHost(runtime, options);
  Object.defineProperty(runtime, 'nativeHost', { get: () => hosts.get(runtime) ?? null });
  if (runtime.has('重置所有游戏状态'))
    runtime.decorateBinding(
      '重置所有游戏状态',
      (reset) =>
        function (...args) {
          resetTokens.set(runtime, Symbol('runtime-reset'));
          hosts.get(runtime)?.dispose();
          if (runtime.players?.localIsObserver) runtime.platform.advanceGeneration?.();
          return reset.apply(this, args);
        },
    );
}
