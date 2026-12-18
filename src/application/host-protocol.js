import { ACTION_TYPES } from './protocol.js';
import { STATE_BUNDLE_CAPABILITY, validateStateMessage } from '../features/network/state-messages.js';
import { COMPACT_MONSTERS_CAPABILITY } from '../features/network/compact-monster-state.js';
import { DEVELOPER_TOOLS_CAPABILITY } from '../features/debug/network-commands.js';
import { ENDING_DEFEAT_CAPABILITY } from '../features/network/ending-state.js';
import { RECIPE_KNOWLEDGE_CAPABILITY } from '../features/crafting/recipe-knowledge.js';
import { GAME_SETUP_CAPABILITY } from '../features/network/game-setup.js';
import { PLAYER_EXPLORATION_CAPABILITY } from '../features/network/player-exploration.js';
import { REST_INTENT_CAPABILITY } from '../features/network/rest-intent.js';
import { CHALLENGE_STATE_CAPABILITY } from '../features/network/challenge-state.js';
import { PICKUP_FEEDBACK_CAPABILITY } from '../features/network/pickup-receipts.js';
import { AUDIO_FEEDBACK_CAPABILITY } from '../features/network/audio-receipts.js';
import { TELEPORT_POINTS_CAPABILITY } from '../features/network/teleport-state.js';
import {
  AUTO_MOVE_LIMIT_CAPABILITY,
  ITEM_USE_MODE_CAPABILITY,
  MOVE_FEEDBACK_CAPABILITY,
  MOVE_ROUTE_ORIGIN_CAPABILITY,
  PARTY_WALK_THROUGH_CAPABILITY,
  EQUIPMENT_STATE_CAPABILITY,
} from '../features/network/action-parity.js';
import {
  PET_MANAGEMENT_CAPABILITY,
  isPetManagementReceipt,
  isLegacyPetManagementView,
  petManagementWireLimits,
  petManagementReceiptLimits,
} from '../features/network/pet-management-state.js';
import { validateServerMessage } from '../features/network/server-messages.js';
import {
  isItemInteractionList,
  itemInteractionWireLimits,
} from '../features/network/item-interaction-state.js';
import { isUpgradeView } from '../features/player/upgrade.js';
import { isTradeView, MAX_TRADE_VIEW_BYTES } from '../features/network/trade-state.js';
import { isTeamRecoveryView, MAX_TEAM_RECOVERY_VIEW_BYTES } from '../features/network/team-recovery-state.js';
import {
  cloneHostData,
  diffHostFloor,
  hostStateKey,
  hostWireBytes,
  hostPacketBytes,
} from '../features/network/host-state-data.js';
import {
  HOST_PROTOCOL_LEDGER_FORMAT,
  HOST_PROTOCOL_LEDGER_VERSION,
  readHostProtocolLedger,
} from '../persistence/host-protocol-ledger.js';

const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const sideEvents = new Set([
  'openUI',
  'openConfirm',
  'startPlacement',
  'startUpgradePhase',
  'notification',
  'logging',
  'gameover',
  'chat',
  'ping',
  'emote',
  'tradeRequest',
]);
const types = new Set(ACTION_TYPES);
const MAX_QUEUED_DELIVERIES_PER_CLIENT = 64;
export const MAX_COALESCED_MOVES = 8;
const baseServerCapabilities = [
  DEVELOPER_TOOLS_CAPABILITY,
  STATE_BUNDLE_CAPABILITY,
  COMPACT_MONSTERS_CAPABILITY,
  RECIPE_KNOWLEDGE_CAPABILITY,
  PET_MANAGEMENT_CAPABILITY,
  ENDING_DEFEAT_CAPABILITY,
  GAME_SETUP_CAPABILITY,
  PLAYER_EXPLORATION_CAPABILITY,
  REST_INTENT_CAPABILITY,
  CHALLENGE_STATE_CAPABILITY,
  PICKUP_FEEDBACK_CAPABILITY,
  AUDIO_FEEDBACK_CAPABILITY,
  TELEPORT_POINTS_CAPABILITY,
  AUTO_MOVE_LIMIT_CAPABILITY,
  ITEM_USE_MODE_CAPABILITY,
  MOVE_FEEDBACK_CAPABILITY,
  MOVE_ROUTE_ORIGIN_CAPABILITY,
  EQUIPMENT_STATE_CAPABILITY,
];
const tradeWireLimits = Object.freeze({ maxNodes: 2048, maxDepth: 8, maxBytes: MAX_TRADE_VIEW_BYTES });
const teamRecoveryWireLimits = Object.freeze({
  maxNodes: 128,
  maxDepth: 4,
  maxBytes: MAX_TEAM_RECOVERY_VIEW_BYTES,
});
const refusal = (code, message = code) => ({ ok: false, code, message });
const ledgerFailure = (code) => Object.assign(new TypeError(`Host protocol ledger: ${code}`), { code });
const dialogueId = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const dialogueText = (value, maximum) => typeof value === 'string' && value.length <= maximum;
function validCurrentDialogue(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    ['dialogue', 'feeNpc'].includes(value.type) &&
    dialogueId(value.sessionId) &&
    counter(value.stepRevision) &&
    dialogueText(value.title, 1024) &&
    dialogueText(value.text, 16384) &&
    ['continue', 'options', 'input'].includes(value.mode) &&
    (value.placeholder === undefined || dialogueText(value.placeholder, 1024)) &&
    Object.keys(value).every((key) =>
      ['type', 'sessionId', 'stepRevision', 'title', 'text', 'mode', 'choices', 'placeholder'].includes(key),
    ) &&
    Array.isArray(value.choices) &&
    value.choices.length <= 64 &&
    (value.mode === 'options' ? value.choices.length > 0 : value.choices.length === 0) &&
    value.choices.every(
      (choice) =>
        choice &&
        typeof choice === 'object' &&
        !Array.isArray(choice) &&
        Object.keys(choice).length === 2 &&
        Object.keys(choice).every((key) => ['id', 'label'].includes(key)) &&
        dialogueId(choice.id) &&
        dialogueText(choice.label, 1024),
    ) &&
    new Set(value.choices.map((choice) => choice.id)).size === value.choices.length &&
    (value.type !== 'feeNpc' ||
      (value.mode === 'options' && value.choices.length === 1 && value.choices[0].id === 'accept'))
  );
}

function validCurrentUpgrade(value) {
  return (
    value !== null &&
    !Array.isArray(value) &&
    value.closed !== true &&
    isUpgradeView(value) &&
    Object.keys(value).every((key) =>
      ['type', 'phaseId', 'sessionId', 'floor', 'title', 'choices', 'selected', 'remaining'].includes(key),
    )
  );
}

function validCurrentPet(value) {
  return isLegacyPetManagementView(value);
}

/**
 * A transport-free production authority. attach() is a TRUSTED identity binding, not authentication.
 * Executors must not await work they enqueue on this same authority. An injected native capture is
 * performed once per publication, then only the issuing actor's private tree goes to each connection.
 */
export class HostProtocol {
  #send;
  #capture;
  #execute;
  #readDialogue;
  #readUpgrade;
  #readTrade;
  #readTeamRecovery;
  #readPet;
  #readItemInteractions;
  #readActionEpoch;
  #readWorldEpoch;
  #now;
  #onError;
  #deliveryBoundary;
  #immediateActionAck;
  #coalesceMoves;
  #movePublicationInterval;
  #movePublicationTimer = null;
  #movesAwaitingPublication = false;
  #lastCaptureAt = -Infinity;
  #serverCapabilities;
  #deliveries = new Set();
  #clients = new Map();
  #actors = new Map();
  #queue = [];
  #head = 0;
  #running = false;
  #waiters = [];
  #captureHold = null;
  #disposed = false;
  #revision = 0;
  #frame = null;
  #captureToken = null;
  #floorRevision = 0;
  #log;
  #logHead = 0;
  #logLength = 0;
  #logBytes = 0;
  #limits;
  #ledgerStarted = false;

  constructor({
    send,
    capture,
    execute,
    readCurrentDialogue = () => null,
    readCurrentUpgrade = () => null,
    readCurrentTrade = () => null,
    readCurrentTeamRecovery = () => null,
    readCurrentPet = () => null,
    readCurrentItemInteractions = () => [],
    readActionEpoch = () => null,
    readWorldEpoch = () => null,
    now = () => Date.now(),
    onError = () => {},
    deliveryBoundary = null,
    immediateActionAck = false,
    coalesceMoves = false,
    movePublicationInterval = 0,
    partyWalkThrough = false,
    maxClients = 64,
    maxQueue = 256,
    maxRemembered = 512,
    maxLog = 512,
    maxLogBytes = 32 * 1024 * 1024,
    actionsPerSecond = 100,
    actionBurst = 200,
    maxBatch = 32,
  } = {}) {
    if (
      [
        send,
        capture,
        execute,
        readCurrentDialogue,
        readCurrentUpgrade,
        readCurrentTrade,
        readCurrentTeamRecovery,
        readCurrentPet,
        readCurrentItemInteractions,
        readActionEpoch,
        readWorldEpoch,
        now,
        onError,
      ].some((fn) => typeof fn !== 'function')
    )
      throw new TypeError('HostProtocol requires transport, capture and execution ports');
    const limits = {
      maxClients,
      maxQueue,
      maxRemembered,
      maxLog,
      maxLogBytes,
      actionsPerSecond,
      actionBurst,
      maxBatch,
    };
    if (deliveryBoundary !== null && typeof deliveryBoundary !== 'function')
      throw new TypeError('A delivery boundary must be a trusted function');
    if (!Number.isSafeInteger(movePublicationInterval) || movePublicationInterval < 0 || movePublicationInterval > 100)
      throw new RangeError('Invalid movement publication interval');
    if (Object.values(limits).some((value) => !Number.isSafeInteger(value) || value < 1))
      throw new RangeError('Invalid host resource limit');
    this.#limits = Object.freeze(limits);
    this.#send = send;
    this.#capture = capture;
    this.#execute = execute;
    this.#readDialogue = readCurrentDialogue;
    this.#readUpgrade = readCurrentUpgrade;
    this.#readTrade = readCurrentTrade;
    this.#readTeamRecovery = readCurrentTeamRecovery;
    this.#readPet = readCurrentPet;
    this.#readItemInteractions = readCurrentItemInteractions;
    this.#readActionEpoch = readActionEpoch;
    this.#readWorldEpoch = readWorldEpoch;
    this.#now = now;
    this.#onError = onError;
    this.#deliveryBoundary = deliveryBoundary;
    this.#immediateActionAck = immediateActionAck === true;
    this.#coalesceMoves = coalesceMoves;
    this.#movePublicationInterval = this.#immediateActionAck && coalesceMoves ? movePublicationInterval : 0;
    this.#serverCapabilities = partyWalkThrough
      ? [...baseServerCapabilities, PARTY_WALK_THROUGH_CAPABILITY]
      : baseServerCapabilities;
    this.#log = new Array(maxLog);
  }

  get revision() {
    return this.#revision;
  }
  get size() {
    return this.#clients.size;
  }
  get statistics() {
    return Object.freeze({
      revision: this.#revision,
      clients: this.size,
      queued: this.#queue.length - this.#head,
      logEntries: this.#logLength,
      logBytes: this.#logBytes,
      deliveryTasks: this.#deliveries.size,
    });
  }

  /** Trusted synchronous savepoint capture, including inside our own FIFO task. The parent must
   * freeze incoming intents and capture the native world/peer mapping at this same boundary.
   * Queued future timers are not serialized or executed here; no retained result is trimmed.
   */
  exportLedger() {
    if (this.#disposed) throw ledgerFailure('HOST_LEDGER_CLOSED');
    if (this.#clients.size !== this.#actors.size) throw ledgerFailure('HOST_LEDGER_INCONSISTENT');
    const actors = [];
    for (const [connection, client] of this.#clients) {
      if (client.connection !== connection || this.#actors.get(client.actorId) !== client)
        throw ledgerFailure('HOST_LEDGER_INCONSISTENT');
      if (client.pending.size || [...client.records.values()].some((record) => !record.response))
        throw ledgerFailure('HOST_LEDGER_UNSETTLED');
      const finished = client.finished.slice(client.finishedHead);
      if (finished.length !== client.records.size || new Set(finished).size !== finished.length)
        throw ledgerFailure('HOST_LEDGER_INCONSISTENT');
      const results = finished.map((seq) => {
        const record = client.records.get(seq);
        if (!record || record.seq !== seq || record.response.seq !== seq)
          throw ledgerFailure('HOST_LEDGER_INCONSISTENT');
        // An early wire receipt promises the next frame. A save has a committed revision only.
        const response = record.deferred && record.response.rev > this.#revision
          ? { ...record.response, rev: this.#revision }
          : record.response;
        return { event: record.event, response };
      });
      actors.push({
        actorId: client.actorId,
        highWater: client.highWater,
        finishedHigh: client.finishedHigh,
        ackSeq: client.ackSeq,
        results,
      });
    }
    return readHostProtocolLedger(
      {
        format: HOST_PROTOCOL_LEDGER_FORMAT,
        version: HOST_PROTOCOL_LEDGER_VERSION,
        revision: this.#revision,
        actors,
      },
      { maxClients: this.#limits.maxClients, maxRemembered: this.#limits.maxRemembered },
    );
  }

  #checkFreshLedger() {
    if (this.#disposed) throw ledgerFailure('HOST_LEDGER_CLOSED');
    if (
      this.#ledgerStarted ||
      this.#running ||
      this.#queue.length !== this.#head ||
      this.#clients.size ||
      this.#actors.size ||
      this.#frame !== null ||
      this.#revision !== 0 ||
      this.#floorRevision !== 0 ||
      this.#logLength ||
      this.#logBytes ||
      this.#deliveries.size
    )
      throw ledgerFailure('HOST_LEDGER_NOT_FRESH');
  }

  /** Authority hydration, not authentication. Native bodies and the peer/session mapping must be
   * restored and checked by the parent before these freshly selected connection strings are bound.
   * All data/allocation checks precede installation; no announce, old UI or transport call runs.
   */
  hydrateLedger(input, trustedBindings) {
    this.#checkFreshLedger();
    const saved = readHostProtocolLedger(input, {
      maxClients: this.#limits.maxClients,
      maxRemembered: this.#limits.maxRemembered,
    });
    let bindings;
    try {
      bindings = cloneHostData(trustedBindings, {
        maxNodes: 500000,
        maxDepth: 4,
        maxBytes: 1024 * 1024,
      });
    } catch {
      throw ledgerFailure('HOST_LEDGER_BINDINGS');
    }
    if (!Array.isArray(bindings) || bindings.length !== saved.actors.length)
      throw ledgerFailure('HOST_LEDGER_BINDINGS');
    const connections = new Set(),
      selected = new Map();
    for (const binding of bindings) {
      if (
        !binding ||
        Array.isArray(binding) ||
        Object.keys(binding).length !== 2 ||
        !Object.hasOwn(binding, 'actorId') ||
        !Object.hasOwn(binding, 'connection') ||
        typeof binding.actorId !== 'string' ||
        !binding.actorId.trim() ||
        binding.actorId.length > 256 ||
        typeof binding.connection !== 'string' ||
        !binding.connection ||
        binding.connection.length > 256 ||
        selected.has(binding.actorId) ||
        connections.has(binding.connection)
      )
        throw ledgerFailure('HOST_LEDGER_BINDINGS');
      selected.set(binding.actorId, binding.connection);
      connections.add(binding.connection);
    }
    if (saved.actors.some((actor) => !selected.has(actor.actorId)))
      throw ledgerFailure('HOST_LEDGER_BINDINGS');
    const clients = new Map(),
      actors = new Map();
    let now;
    try {
      now = this.#now();
    } catch {
      throw ledgerFailure('HOST_LEDGER_CLOCK');
    }
    if (!Number.isFinite(now)) throw ledgerFailure('HOST_LEDGER_CLOCK');
    for (const entry of saved.actors) {
      const connection = selected.get(entry.actorId);
      const records = new Map(),
        finished = [];
      for (const result of entry.results) {
        const response = result.response,
          accepted = result.event === 'actionAck';
        const outcome = Object.freeze({
          ok: accepted,
          revision: response.rev,
          ...(accepted ? {} : { code: response.code }),
        });
        records.set(response.seq, {
          seq: response.seq,
          replay: false,
          response,
          event: result.event,
          promise: Promise.resolve(outcome),
        });
        finished.push(response.seq);
      }
      const client = {
        connection,
        actorId: entry.actorId,
        token: Symbol('host-connection'),
        ready: false,
        suspended: true,
        negotiated: false,
        recipeKnowledge: false,
        gameSetup: false,
        playerExploration: false,
        moveFeedback: false,
        teleportPoints: false,
        petManagement: false,
        endingDefeat: false,
        petGeneration: 0,
        previousPetGeneration: 0,
        previousPet: null,
        itemGeneration: 0,
        previousItemGeneration: 0,
        previousItemInteractions: [],
        previous: null,
        previousDialogue: null,
        previousUpgrade: null,
        previousTrade: null,
        previousTeamRecovery: null,
        floorRevision: saved.revision,
        faultAnnounced: false,
        highWater: entry.highWater,
        finishedHigh: entry.finishedHigh,
        ackSeq: entry.ackSeq,
        pending: new Set(),
        records,
        finished,
        finishedHead: 0,
        // Rate-limit clocks are process-local, not serialized execution or replay authority.
        tokens: this.#limits.actionBurst,
        refilledAt: now,
        delivery: new AbortController(),
        deliveryTail: null,
        receiptTail: null,
        deliveryPending: 0,
      };
      client.delivery.abort(); // Hydrated peers have no live transport until an explicit resume.
      clients.set(connection, client);
      actors.set(entry.actorId, client);
    }
    // A supplied clock is a trusted callback; reject reentrant use/disposal before installing anything.
    this.#checkFreshLedger();
    this.#clients = clients;
    this.#actors = actors;
    this.#revision = saved.revision;
    this.#floorRevision = saved.revision;
    this.#ledgerStarted = true;
    return Object.freeze({
      revision: saved.revision,
      actorIds: Object.freeze(saved.actors.map((actor) => actor.actorId)),
    });
  }

  attach(connection, { actorId } = {}) {
    if (this.#disposed) throw new Error('HostProtocol is closed');
    if (this.#captureHold) throw Object.assign(new Error('CHECKPOINT_BUSY'), { code: 'CHECKPOINT_BUSY' });
    if (
      typeof connection !== 'string' ||
      !connection ||
      connection.length > 256 ||
      typeof actorId !== 'string' ||
      !actorId.trim() ||
      actorId.length > 256
    )
      throw new TypeError('Trusted connection and actor identities are required');
    if (this.#clients.has(connection) || this.#actors.has(actorId))
      throw new Error('Identity already attached');
    if (this.size >= this.#limits.maxClients) throw new RangeError('Host connection limit exceeded');
    this.#ledgerStarted = true;
    const client = {
      connection,
      actorId,
      token: Symbol('host-connection'),
      ready: false,
      suspended: false,
      negotiated: false,
      recipeKnowledge: false,
      gameSetup: false,
      playerExploration: false,
      challengeState: false,
      compactMonsters: false,
      pickupFeedback: false,
      moveFeedback: false,
      equipmentState: false,
      teleportPoints: false,
      petManagement: false,
      endingDefeat: false,
      petGeneration: 0,
      previousPetGeneration: 0,
      previousPet: null,
      itemGeneration: 0,
      previousItemGeneration: 0,
      previousItemInteractions: [],
      previous: null,
      previousDialogue: null,
      previousUpgrade: null,
      previousTrade: null,
      previousTeamRecovery: null,
      floorRevision: 0,
      faultAnnounced: false,
      highWater: 0,
      finishedHigh: 0,
      ackSeq: 0,
      pending: new Set(),
      records: new Map(),
      finished: [],
      finishedHead: 0,
      tokens: this.#limits.actionBurst,
      refilledAt: this.#now(),
      delivery: new AbortController(),
      deliveryTail: null,
      receiptTail: null,
      deliveryPending: 0,
    };
    this.#clients.set(connection, client);
    this.#actors.set(actorId, client);
    // A v1 GameSession has not bound minimum-v2 subscriptions until this legacy-safe announcement.
    this.#trackDelivery(
      (async () => {
        if (await this.#deliver(client, 'logging', { protocol: 2, content: '已连接权威宿主', type: '信息' }))
          await this.#deliver(client, 'serverCapabilities', {
            protocol: 2,
            capabilities: this.#serverCapabilities,
          });
      })(),
    );
    return actorId;
  }

  /** Trusted logical-session metadata, never an identity selected by a wire payload. */
  sessionState(connection) {
    const client = this.#clients.get(connection);
    if (!client || !this.#current(client) || this.#actors.get(client.actorId) !== client) return null;
    return Object.freeze({ playerId: client.actorId, lastSeq: client.highWater, ackSeq: client.ackSeq });
  }

  /** Output readiness, not merely a retained logical-session identity. */
  isActorReady(actorId) {
    const client = this.#actors.get(actorId);
    return !!(client && this.#current(client) && client.ready && client.negotiated && !client.suspended);
  }

  /** Logical sessions can survive a transport outage without leaving a physical player behind. */
  isActorSuspended(actorId) {
    return this.#actors.get(actorId)?.suspended === true;
  }

  /** null means no negotiated recipient yet; cold restored cursors must survive attachment. */
  petManagementFormat(actorId) {
    const client = this.#actors.get(actorId);
    return client && this.#current(client) && client.negotiated ? client.petManagement : null;
  }

  /** Native UI changes join the issuing task's state/ACK publication, not another FIFO capture.
   * An unsuccessful command can re-present the same receipt without changing its session token.
   */
  markPetInteraction(actorId) {
    const client = this.#actors.get(actorId);
    if (!client || !this.#current(client)) return false;
    if (!counter(client.petGeneration + 1)) throw new RangeError('Pet presentation generation exhausted');
    client.petGeneration++;
    return true;
  }

  /** Temporary native quotes join this task's state/ACK publication, including unchanged retries. */
  markItemInteraction(actorId) {
    const client = this.#actors.get(actorId);
    if (!client || !this.#current(client)) return false;
    if (!counter(client.itemGeneration + 1)) throw new RangeError('Item presentation generation exhausted');
    client.itemGeneration++;
    return true;
  }

  /** Reserved server-only transport retirement. It cancels output, not an admitted native intent. */
  cancelOutput(connection) {
    const client = this.#clients.get(connection);
    if (!client || !this.#current(client)) return false;
    client.delivery.abort();
    return true;
  }

  /** Stop new state delivery immediately; admitted work and its first result still belong to this client. */
  suspend(connection) {
    if (this.#captureHold) return false;
    const client = this.#clients.get(connection);
    if (!client || !this.#current(client) || this.#actors.get(client.actorId) !== client) return false;
    client.delivery.abort();
    client.ready = false;
    client.suspended = true;
    client.previous = null;
    client.previousDialogue = null;
    client.previousPet = null;
    this.#frame?.pet.delete(client.actorId);
    client.previousItemInteractions = [];
    this.#frame?.itemInteractions.delete(client.actorId);
    this.#frame?.itemGenerations.delete(client.actorId);
    client.previousTrade = null;
    this.#frame?.trade.delete(client.actorId);
    client.previousTeamRecovery = null;
    this.#frame?.teamRecovery.delete(client.actorId);
    return true;
  }

  /** Reopen negotiation on our own FIFO, without changing the actor or replay/idempotency ledger.
   * A trusted presence transition runs before the capability offer can trigger a new snapshot.
   * The callback already owns this FIFO and must not enqueue and await another host task. */
  resume(connection, beforeOffer = null) {
    if (beforeOffer !== null && typeof beforeOffer !== 'function')
      return Promise.reject(new TypeError('A trusted resume transition must be a function'));
    const client = this.#clients.get(connection);
    if (!client || !this.#current(client)) return Promise.resolve(refusal('GONE'));
    return this.#enqueueWithDelivery(async () => {
      if (!this.#current(client) || this.#actors.get(client.actorId) !== client) return refusal('GONE');
      client.delivery.abort();
      client.delivery = new AbortController();
      client.deliveryTail = null;
      client.receiptTail = null;
      client.deliveryPending = 0;
      client.ready = false;
      client.suspended = false;
      client.negotiated = false;
      client.recipeKnowledge = false;
      client.gameSetup = false;
      client.playerExploration = false;
      client.challengeState = false;
      client.compactMonsters = false;
      client.pickupFeedback = false;
      client.moveFeedback = false;
      client.equipmentState = false;
      client.teleportPoints = false;
      client.petManagement = false;
      client.previous = null;
      client.previousDialogue = null;
      client.previousPet = null;
      this.#frame?.pet.delete(client.actorId);
      client.previousItemInteractions = [];
      this.#frame?.itemInteractions.delete(client.actorId);
      this.#frame?.itemGenerations.delete(client.actorId);
      client.previousTrade = null;
      this.#frame?.trade.delete(client.actorId);
      client.previousTeamRecovery = null;
      this.#frame?.teamRecovery.delete(client.actorId);
      client.faultAnnounced = false;
      if (beforeOffer) {
        let transition;
        try {
          transition = await beforeOffer();
        } catch (error) {
          client.ready = false;
          client.suspended = true;
          client.delivery.abort();
          throw error;
        }
        if (!this.#current(client) || this.#actors.get(client.actorId) !== client || client.suspended)
          return refusal('GONE');
        if (transition?.ok !== true) {
          client.ready = false;
          client.suspended = true;
          client.delivery.abort();
          return transition ?? refusal('RESUME_REFUSED');
        }
      }
      const revision = this.#revision;
      const controller = client.delivery;
      const deliveryResult = this.#deliverPacketsQueued(client, [
        { event: 'logging', data: { protocol: 2, content: '已恢复权威宿主连接', type: '信息' } },
        { event: 'serverCapabilities', data: { protocol: 2, capabilities: this.#serverCapabilities } },
      ]).then((ok) => {
        if (!this.#current(client) || client.delivery !== controller || client.suspended)
          return refusal('GONE');
        return ok ? { ok: true, revision } : refusal('DELIVERY_REFUSED');
      });
      return { deliveryResult };
    });
  }

  detach(connection) {
    if (this.#captureHold && !this.#disposed) return false;
    const client = this.#clients.get(connection);
    if (!client) return false;
    client.delivery.abort();
    this.#clients.delete(connection);
    this.#actors.delete(client.actorId);
    client.ready = false;
    client.suspended = true;
    client.previous = null;
    client.previousDialogue = null;
    client.previousTrade = null;
    client.records.clear();
    client.previousItemInteractions = [];
    client.previousTeamRecovery = null;
    client.finished = [];
    client.finishedHead = 0;
    this.#frame?.self.delete(client.actorId);
    this.#frame?.dialogue.delete(client.actorId);
    this.#frame?.pet.delete(client.actorId);
    this.#frame?.petGenerations.delete(client.actorId);
    this.#frame?.itemInteractions.delete(client.actorId);
    this.#frame?.itemGenerations.delete(client.actorId);
    this.#frame?.upgrade.delete(client.actorId);
    this.#frame?.trade.delete(client.actorId);
    this.#frame?.teamRecovery.delete(client.actorId);
    return true;
  }

  #current(client) {
    return !this.#disposed && this.#clients.get(client.connection) === client;
  }
  #report(error) {
    try {
      this.#onError(error);
    } catch {
      /* Diagnostics never execute or replay an intent. */
    }
  }
  #trackDelivery(promise) {
    this.#deliveries.add(promise);
    promise.then(
      () => this.#deliveries.delete(promise),
      (error) => {
        this.#deliveries.delete(promise);
        this.#report(error);
      },
    );
    return promise;
  }

  #deliver(client, event, data) {
    // State/side/ledger builders already produce deeply frozen trees. Detach the
    // small announcement envelopes as well before a trusted delivery port can wait.
    const controller = client.delivery;
    const current = () =>
      this.#current(client) &&
      client.delivery === controller &&
      !client.suspended &&
      !controller.signal.aborted;
    const refused = () => {
      if (!current()) return false;
      client.ready = false;
      client.previousPet = null;
      this.#frame?.pet.delete(client.actorId);
      client.previousItemInteractions = [];
      this.#frame?.itemInteractions.delete(client.actorId);
      this.#frame?.itemGenerations.delete(client.actorId);
      client.previousTrade = null;
      this.#frame?.trade.delete(client.actorId);
      client.previousTeamRecovery = null;
      this.#frame?.teamRecovery.delete(client.actorId);
      return false;
    };
    let payload;
    try {
      payload = Object.isFrozen(data) ? data : cloneHostData(data, { omitUndefined: true });
    } catch (error) {
      this.#report(error);
      return Promise.resolve(refused());
    }
    const commit = () => {
      if (!current()) return false;
      try {
        const accepted = this.#send(client.connection, event, payload);
        if (accepted && typeof accepted.then === 'function') {
          Promise.resolve(accepted).catch((error) => this.#report(error));
          throw new TypeError('Host send must synchronously admit or refuse a packet');
        }
        if (accepted !== false) return true;
      } catch (error) {
        this.#report(error);
      }
      return refused();
    };
    return this.#trackDelivery(
      (async () => {
        if (!current()) return false;
        try {
          // Frozen packet delivery may wait for IPC credit, never for another task on this FIFO.
          const accepted =
            this.#deliveryBoundary === null
              ? commit()
              : await this.#deliveryBoundary(client.connection, event, payload, commit, {
                  signal: controller.signal,
                  current,
                  cancel: () => controller.abort(),
                });
          if (typeof accepted !== 'boolean') throw new TypeError('Invalid delivery boundary result');
          return accepted || refused();
        } catch (error) {
          this.#report(error);
          return refused();
        }
      })(),
    );
  }

  async #deliverPackets(client, packets) {
    const controller = client.delivery;
    for (const packet of packets) {
      // Suspension may happen synchronously after the state packet. An old transport's
      // deliberately paused UI is not a failure of the native operation or its first result.
      if (
        !this.#current(client) ||
        client.suspended ||
        client.delivery !== controller ||
        controller.signal.aborted
      )
        return false;
      if (await this.#deliver(client, packet.event, packet.data)) continue;
      if (
        ['openUI', 'startUpgradePhase', 'tradeRequest'].includes(packet.event) &&
        this.#current(client) &&
        !client.suspended &&
        client.delivery === controller &&
        !controller.signal.aborted
      )
        await this.#deliver(
          client,
          'resyncRequired',
          cloneHostData({ protocol: 2, reason: 'SIDE_PUBLICATION_FAILED' }),
        );
      return false;
    }
    return true;
  }

  #queueClientDelivery(client, run, lane = 'deliveryTail') {
    if (client.deliveryPending >= MAX_QUEUED_DELIVERIES_PER_CLIENT) {
      client.ready = false;
      client.delivery.abort();
      client.delivery = new AbortController();
      client.deliveryTail = null;
      client.receiptTail = null;
      client.deliveryPending = 0;
      void this.#deliver(client, 'resyncRequired',
        cloneHostData({ protocol: 2, reason: 'OUTPUT_BACKPRESSURE' }));
      return Promise.resolve(false);
    }
    client.deliveryPending++;
    const controller = client.delivery,
      execute = () =>
        this.#current(client) && client.delivery === controller && !client.suspended && !controller.signal.aborted
          ? run()
          : false,
      previous = client[lane];
    let task;
    try {
      task = previous ? previous.then(execute, execute) : Promise.resolve().then(execute);
    } catch (error) {
      task = Promise.reject(error);
    }
    const tail = task.then(() => undefined, () => undefined);
    client[lane] = tail;
    void tail.then(() => {
      if (client[lane] === tail) client[lane] = null;
      if (client.delivery === controller) client.deliveryPending--;
    });
    return this.#trackDelivery(task);
  }

  #deliverQueued(client, event, data) {
    return this.#queueClientDelivery(client, () => this.#deliver(client, event, data));
  }

  #deliverActionReceipt(client, event, data, deferred = false) {
    const payload = deferred ? Object.freeze({ ...data, deferred: true }) : data;
    // Realtime receipts can overtake state. Both queues share the transport lifetime and budget.
    const priority = this.#immediateActionAck && (deferred || event === 'actionRejected');
    return this.#queueClientDelivery(
      client,
      () => this.#deliver(client, event, payload),
      priority ? 'receiptTail' : 'deliveryTail',
    );
  }

  #deliverPacketsQueued(client, packets) {
    return this.#queueClientDelivery(client, () => this.#deliverPackets(client, packets));
  }

  #enqueue(run, movingClient = null) {
    if (this.#disposed) return Promise.resolve(refusal('CLOSED'));
    if (this.#queue.length - this.#head >= this.#limits.maxQueue)
      return Promise.resolve(refusal('QUEUE_FULL'));
    this.#ledgerStarted = true;
    const promise = new Promise((resolve, reject) => this.#queue.push({ run, resolve, reject, movingClient }));
    if (!this.#running) void this.#drain();
    return promise;
  }

  // Ordering the snapshot and its revision belongs to the room FIFO. The caller still awaits
  // its own delivery, but a blocked recipient does not stop gameplay for the rest of the room.
  #enqueueWithDelivery(prepare) {
    return this.#enqueue(prepare).then((result) => result.deliveryResult ?? result);
  }

  async #drain() {
    this.#running = true;
    let processed = 0;
    try {
      while (this.#head < this.#queue.length) {
        const task = this.#queue[this.#head++];
        if (!this.#disposed && task.movingClient) {
          processed += await this.#runMoveBatch(task, Math.min(MAX_COALESCED_MOVES, this.#limits.maxBatch - processed));
        } else {
          try {
            task.resolve(this.#disposed ? refusal('CLOSED') : await task.run());
          } catch (error) {
            task.reject(error);
          }
          processed++;
        }
        // A capture lease holds even an empty FIFO. Its release is a reserved direct control,
        // never another task behind the lease itself. Already-admitted successors remain bounded.
        if (this.#captureHold) await this.#captureHold.wait;
        if (this.#head > 128 && this.#head * 2 > this.#queue.length) {
          this.#queue = this.#queue.slice(this.#head);
          this.#head = 0;
        }
        if (processed >= this.#limits.maxBatch) {
          processed = 0;
          if (this.#head < this.#queue.length && !this.#disposed)
            await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }
    } finally {
      this.#queue = [];
      this.#head = 0;
      this.#running = false;
      for (const resolve of this.#waiters.splice(0)) resolve();
    }
  }

  /** Preserve FIFO execution and per-actor receipts. Ready moves from different players can
   * share one capture and publication, bounded by the next non-move or floor transition. */
  async #runMoveBatch(first, limit) {
    const completed = [];
    const movers = new Set();
    const results = [];
    const epoch = this.#readWorldEpoch();
    let task = first;
    for (;;) {
      movers.add(task.movingClient);
      try {
        completed.push({ task, value: await task.run(results) });
      } catch (error) {
        completed.push({ task, failed: true, error });
      }
      const next = this.#queue[this.#head];
      if (
        this.#disposed || completed.length >= limit || !next?.movingClient ||
        movers.has(next.movingClient) || this.#readWorldEpoch() !== epoch
      ) break;
      task = this.#queue[this.#head++];
    }
    try {
      if (results.length) {
        const delay = this.#lastCaptureAt + this.#movePublicationInterval - this.#now();
        if (
          this.#movePublicationInterval > 0 &&
          delay > 0 && delay <= this.#movePublicationInterval &&
          this.#readWorldEpoch() === epoch &&
          results.every(({ result }) => result.ok && result.footsteps > 0)
        ) {
          this.#movesAwaitingPublication = true;
          this.#scheduleMovePublication(delay);
        } else await this.#publishActionResults(results);
      }
      for (const entry of completed)
        if (entry.failed) entry.task.reject(entry.error);
        else entry.task.resolve(entry.value);
    } catch (error) {
      for (const { task } of completed) task.reject(error);
    }
    return completed.length;
  }

  #scheduleMovePublication(delay) {
    if (this.#movePublicationTimer !== null || this.#disposed) return;
    this.#movePublicationTimer = setTimeout(() => {
      this.#movePublicationTimer = null;
      if (!this.#movesAwaitingPublication) return;
      void this.#enqueue(() => this.#movesAwaitingPublication ? this.#refresh() : null).then(
        (result) => {
          if (result?.code === 'QUEUE_FULL' && this.#movesAwaitingPublication)
            this.#scheduleMovePublication(this.#movePublicationInterval);
        },
        () => {}, // #refresh already reports and requests recovery.
      );
    }, delay);
  }

  /** Includes work submitted reentrantly by state/ACK/UI delivery, not merely the first executor. */
  async idle() {
    for (;;) {
      if (this.#running || this.#queue.length > this.#head)
        await new Promise((resolve) => this.#waiters.push(resolve));
      else if (this.#movesAwaitingPublication) await this.#enqueue(() => this.#refresh());
      else if (this.#deliveries.size) await Promise.allSettled([...this.#deliveries]);
      else return;
    }
  }

  /** Trusted synchronous joint capture; no refresh, revision bump, projection or notification. */
  captureHold(capture) {
    if (typeof capture !== 'function') return Promise.reject(new TypeError('A capture port is required'));
    return this.#enqueue(async () => {
      if (this.#movesAwaitingPublication) await this.#refresh();
      // Birth announcements/early outcomes do not enqueue a second Host task to send.
      // Drain those independent delivery promises before installing a capture lease.
      while (this.#deliveries.size) await Promise.allSettled([...this.#deliveries]);
      if (this.#disposed) return refusal('CLOSED');
      if (this.#captureHold) throw Object.assign(new Error('CHECKPOINT_BUSY'), { code: 'CHECKPOINT_BUSY' });
      let releaseWait;
      const hold = {
        wait: new Promise((resolve) => {
          releaseWait = resolve;
        }),
        release: null,
      };
      hold.release = () => {
        if (this.#captureHold !== hold) return false;
        this.#captureHold = null;
        releaseWait();
        return true;
      };
      this.#captureHold = hold;
      try {
        const value = capture();
        if (value && typeof value.then === 'function')
          throw new TypeError('Joint capture must be synchronous');
        return Object.freeze({ value, release: hold.release });
      } catch (error) {
        hold.release();
        throw error;
      }
    });
  }

  message(connection, event, data) {
    if (this.#captureHold) return Promise.resolve(refusal('CHECKPOINT_BUSY'));
    const client = this.#clients.get(connection);
    if (!client || this.#disposed) return Promise.resolve(refusal('GONE'));
    if (event === 'clientCapabilities') {
      if (client.negotiated) return Promise.resolve({ ok: true });
      if (
        data?.protocol !== 2 ||
        !Array.isArray(data.capabilities) ||
        data.capabilities.length > 32 ||
        !data.capabilities.every((name) => typeof name === 'string' && name.length <= 80) ||
        !data.capabilities.includes(STATE_BUNDLE_CAPABILITY)
      )
        return Promise.resolve(refusal('CAPABILITY_REQUIRED'));
      client.negotiated = true;
      client.recipeKnowledge = data.capabilities.includes(RECIPE_KNOWLEDGE_CAPABILITY);
      client.gameSetup = data.capabilities.includes(GAME_SETUP_CAPABILITY);
      client.playerExploration = data.capabilities.includes(PLAYER_EXPLORATION_CAPABILITY);
      client.challengeState = data.capabilities.includes(CHALLENGE_STATE_CAPABILITY);
      // Older external bots echo the full offer. The separate request proves they opted into slots.
      client.compactMonsters =
        data.compactMonsters === true && data.capabilities.includes(COMPACT_MONSTERS_CAPABILITY);
      client.pickupFeedback = data.capabilities.includes(PICKUP_FEEDBACK_CAPABILITY);
      client.audioFeedback = data.capabilities.includes(AUDIO_FEEDBACK_CAPABILITY);
      client.moveFeedback = data.capabilities.includes(MOVE_FEEDBACK_CAPABILITY);
      client.equipmentState = data.capabilities.includes(EQUIPMENT_STATE_CAPABILITY);
      client.teleportPoints = data.capabilities.includes(TELEPORT_POINTS_CAPABILITY);
      client.petManagement = data.capabilities.includes(PET_MANAGEMENT_CAPABILITY);
      client.endingDefeat = data.capabilities.includes(ENDING_DEFEAT_CAPABILITY);
      return this.#enqueueWithDelivery(() => this.#snapshot(client));
    }
    if (event === 'requestResync')
      return this.#enqueueWithDelivery(() => this.#resync(client, data?.fromRevision));
    if (event !== 'playerAction') return Promise.resolve(refusal('UNSUPPORTED_EVENT'));
    let action;
    try {
      action = cloneHostData(data, { maxNodes: 10000, maxDepth: 16, maxBytes: 65536 });
    } catch {
      return Promise.resolve(refusal('INVALID'));
    }
    if (
      !action ||
      Array.isArray(action) ||
      action.protocol !== 2 ||
      !counter(action.seq) ||
      action.seq === 0 ||
      typeof action.type !== 'string' ||
      action.type.length > 80 ||
      !(action.ackRev === null || counter(action.ackRev))
    )
      return Promise.resolve(refusal('INVALID'));
    const old = client.records.get(action.seq);
    if (old) {
      if (!this.#allow(client)) return old.promise;
      if (old.response)
        return this.#deliverActionReceipt(client, old.event, old.response, old.deferred).then(() => old.promise);
      else old.replay = true; // At most one retained in-flight replay, not one callback per duplicate.
      return old.promise;
    }
    if (action.seq <= client.highWater) {
      if (!this.#allow(client)) return Promise.resolve(refusal('RATE_LIMITED'));
      const response = cloneHostData({
        protocol: 2,
        seq: action.seq,
        rev: this.#revision,
        code: 'SEQ_EXPIRED',
        message: '该动作首次结果已过期，请恢复状态',
      });
      return this.#trackDelivery(
        (async () => {
          if (await this.#deliverActionReceipt(client, 'actionRejected', response))
            await this.#deliverQueued(
              client,
              'resyncRequired',
              cloneHostData({ protocol: 2, reason: 'SEQ_EXPIRED' }),
            );
          return refusal('SEQ_EXPIRED');
        })(),
      );
    }
    client.highWater = action.seq;
    const record = {
      seq: action.seq,
      replay: false,
      response: null,
      event: null,
      admittedFloor: this.#frame?.floor?.层数,
      admittedEpoch: this.#readActionEpoch(client.actorId),
    };
    record.promise = new Promise((resolve) => {
      record.resolve = resolve;
    });
    client.records.set(action.seq, record);
    if (!this.#allow(client)) this.#finishSoon(client, record, refusal('RATE_LIMITED'));
    else if (!client.negotiated || !client.ready) {
      this.#trackDelivery(
        (async () => {
          const controller = client.delivery;
          await this.#finish(client, record, refusal('NOT_READY'));
          if (client.negotiated && client.delivery === controller && !controller.signal.aborted)
            await this.#deliver(
              client,
              'resyncRequired',
              cloneHostData({ protocol: 2, reason: 'NOT_READY' }),
            );
        })(),
      );
    } else if (action.ackRev !== null && action.ackRev > this.#revision)
      this.#finishSoon(client, record, refusal('INVALID_ACK_REV'));
    else if (!types.has(action.type)) this.#finishSoon(client, record, refusal('UNSUPPORTED'));
    else if (action.type === 'teleportPoint' && !client.teleportPoints)
      this.#finishSoon(client, record, refusal('CAPABILITY_REQUIRED'));
    else if (action.type === 'equip' && action.equipped !== undefined && !client.equipmentState)
      this.#finishSoon(client, record, refusal('CAPABILITY_REQUIRED'));
    else {
      client.pending.add(action.seq);
      this.#enqueue(
        (batch) => this.#action(client, record, action, batch),
        this.#coalesceMoves && action.type === 'move' ? client : null,
      ).then(
        (result) => {
          if (!record.response)
            this.#finishSoon(client, record, result?.ok === false ? result : refusal('CLOSED'));
        },
        (error) => {
          this.#report(error);
          if (!record.response) this.#finishSoon(client, record, refusal('INTERNAL'));
        },
      );
    }
    return record.promise;
  }

  #allow(client) {
    const now = this.#now(),
      elapsed = Math.max(0, now - client.refilledAt);
    client.refilledAt = Math.max(now, client.refilledAt);
    client.tokens = Math.min(
      this.#limits.actionBurst,
      client.tokens + (elapsed * this.#limits.actionsPerSecond) / 1000,
    );
    if (client.tokens < 1) return false;
    client.tokens--;
    return true;
  }

  #finishSoon(client, record, result) {
    return this.#trackDelivery(this.#finish(client, record, result));
  }

  async #finish(
    client,
    record,
    result,
    { send = true, revision = this.#revision, deferred = false } = {},
  ) {
    if (record.response) return;
    client.pending.delete(record.seq);
    client.finishedHigh = Math.max(client.finishedHigh, record.seq);
    const pendingFloor = client.pending.size ? Math.min(...client.pending) - 1 : client.finishedHigh;
    client.ackSeq = Math.max(client.ackSeq, Math.min(client.finishedHigh, pendingFloor));
    const ok = result?.ok !== false;
    const code = typeof result?.code === 'string' ? result.code.slice(0, 80) : 'REJECTED';
    record.event = ok ? 'actionAck' : 'actionRejected';
    record.deferred = deferred;
    record.response = cloneHostData({
      protocol: 2,
      seq: record.seq,
      rev: revision,
      ...(ok && client.moveFeedback && counter(result?.footsteps) && result.footsteps <= 512
        ? { footsteps: result.footsteps }
        : {}),
      ...(ok ? {} : { code, message: String(result?.message ?? code).slice(0, 1024) }),
    });
    client.finished.push(record.seq);
    while (client.finished.length - client.finishedHead > this.#limits.maxRemembered)
      client.records.delete(client.finished[client.finishedHead++]);
    if (client.finishedHead > 128) {
      client.finished = client.finished.slice(client.finishedHead);
      client.finishedHead = 0;
    }
    const outcome = Object.freeze({ ok, revision: record.response.rev, ...(ok ? {} : { code }) });
    if (send) {
      const controller = client.delivery;
      const delivered = this.#deliverActionReceipt(client, record.event, record.response, deferred).then((accepted) => {
        if (accepted && record.replay && client.delivery === controller && !controller.signal.aborted)
          return this.#deliverActionReceipt(client, record.event, record.response, deferred);
      });
      this.#trackDelivery(delivered);
      if (this.#deliveryBoundary === null) await delivered;
    }
    record.resolve(outcome);
  }

  async #action(client, record, action, batch) {
    if (!this.#current(client)) return this.#finish(client, record, refusal('GONE'), { send: false });
    let result;
    try {
      const value = await this.#execute(client.actorId, action, {
        admittedFloor: record.admittedFloor,
        admittedEpoch: record.admittedEpoch,
        minimumFloorRevision: client.floorRevision,
      });
      result =
        value === false || value === null || value?.ok === false || value?.used === false
          ? refusal(value?.code ?? 'REJECTED', value?.message)
          : {
              ok: true,
              ...(action.type === 'move' && counter(value?.footsteps) && value.footsteps <= 512
                ? { footsteps: value.footsteps }
                : {}),
            };
    } catch (error) {
      result = refusal(error?.code ?? 'REJECTED', error?.message);
    }
    if (!result.ok) await this.#finish(client, record, result);
    else if (this.#immediateActionAck)
      await this.#finish(client, record, result, { revision: this.#revision + 1, deferred: true });
    else {
      client.pending.delete(record.seq);
      client.finishedHigh = Math.max(client.finishedHigh, record.seq);
      const pendingFloor = client.pending.size ? Math.min(...client.pending) - 1 : client.finishedHigh;
      client.ackSeq = Math.max(client.ackSeq, Math.min(client.finishedHigh, pendingFloor));
    }
    const entry = { client, record, result };
    if (batch) batch.push(entry);
    else await this.#publishActionResults([entry]);
  }

  async #publishActionResults(entries) {
    let published;
    try {
      published = await this.#refresh(entries.some(({ result }) => result.ok));
    } catch (error) {
      // The shared publication boundary has already gated every receiver and requested recovery.
      for (const { client, record } of entries)
        if (!record.response) await this.#finish(client, record, refusal('STATE_PUBLICATION_FAILED'));
      return;
    }
    for (const { client, record, result } of entries)
      if (!record.response)
        await this.#finish(
          client,
          record,
          published?.failedDeliveries.has(client.token) && !client.suspended
            ? refusal('STATE_PUBLICATION_FAILED')
            : result,
        );
  }

  async #readFrame() {
    // Retained offline bodies keep their inventory in the world/save, but have no recipient.
    // Do not repeatedly serialize their private graphs or rebuild their UI quotes on others' turns.
    const clients = [...this.#clients.values()].filter((client) => client.negotiated && !client.suspended);
    const worldEpoch = this.#readWorldEpoch();
    const raw = await this.#capture(clients.map((client) => client.actorId));
    if (this.#readWorldEpoch() !== worldEpoch) throw new TypeError('Host world changed during capture');
    if (!raw || !(raw.self instanceof Map)) throw new TypeError('Host capture requires a private actor map');
    const options = { omitUndefined: true };
    const frame = {
      worldEpoch,
      floor: cloneHostData(raw.floor, options),
      settings: cloneHostData(raw.settings, options),
      players: cloneHostData(raw.players, options),
      self: new Map(),
      dialogue: new Map(),
      pet: new Map(),
      petGenerations: new Map(),
      itemInteractions: new Map(),
      itemGenerations: new Map(),
      upgrade: new Map(),
      trade: new Map(),
      teamRecovery: new Map(),
      failedDeliveries: new Set(),
    };
    const { recipeKnowledge, gameSetup, ...legacySettings } = frame.settings;
    frame.legacySettings = cloneHostData(legacySettings, options);
    frame.recipeSettings = cloneHostData(
      { ...legacySettings, ...(recipeKnowledge === undefined ? {} : { recipeKnowledge }) },
      options,
    );
    frame.gameSetupSettings = cloneHostData(
      { ...legacySettings, ...(gameSetup === undefined ? {} : { gameSetup }) },
      options,
    );
    for (const client of clients) {
      const projected = cloneHostData(raw.self.get(client.actorId), options);
      // Legacy receivers keep unchanged downed state, not an unknown defeat DTO.
      // The authority and its frozen result are not discarded or recomputed for them.
      // cloneHostData already validated/froze every child; only derive a new immutable root.
      let self = projected;
      if (!client.playerExploration && Object.hasOwn(self, 'exploration')) {
        const { exploration: _exploration, ...legacySelf } = self;
        self = Object.freeze(legacySelf);
      }
      if (!client.pickupFeedback && Object.hasOwn(self, 'pickups')) {
        const { pickups: _pickups, ...legacySelf } = self;
        self = Object.freeze(legacySelf);
      }
      if (!client.audioFeedback && Object.hasOwn(self, 'audio')) {
        const { audio: _audio, ...legacySelf } = self;
        self = Object.freeze(legacySelf);
      }
      if (!client.teleportPoints && Object.hasOwn(self, 'teleports')) {
        const { teleports: _teleports, teleport: _teleport, ...legacySelf } = self;
        self = Object.freeze(legacySelf);
      }
      if (!client.teleportPoints && Object.hasOwn(self, 'teleport')) {
        const { teleport: _teleport, ...legacySelf } = self;
        self = Object.freeze(legacySelf);
      }
      if (!client.endingDefeat && self.ending?.version === 2) self = Object.freeze({ ...self, ending: null });
      const problem = validateStateMessage('stateSnapshot', {
        protocol: 2,
        rev: this.#revision,
        ackSeq: client.ackSeq,
        玩家ID: client.actorId,
        floor: frame.floor,
        settings: frame.settings,
        players: frame.players,
        self,
      });
      if (problem) throw new TypeError(problem);
      frame.self.set(client.actorId, self);
      const rawPet = this.#readPet(client.actorId, { compact: client.petManagement });
      const pet =
        rawPet === null
          ? null
          : cloneHostData(
              rawPet,
              client.petManagement ? petManagementReceiptLimits : petManagementWireLimits,
            );
      if (
        pet !== null &&
        (pet.closed === true || !(client.petManagement ? isPetManagementReceipt(pet) : validCurrentPet(pet)))
      )
        throw new TypeError('Invalid private pet projection');
      frame.pet.set(client.actorId, pet);
      frame.petGenerations.set(client.actorId, client.petGeneration);
      const itemInteractions = cloneHostData(
        this.#readItemInteractions(client.actorId),
        itemInteractionWireLimits,
      );
      if (!isItemInteractionList(itemInteractions))
        throw new TypeError('Invalid private item interaction projection');
      frame.itemInteractions.set(client.actorId, itemInteractions);
      frame.itemGenerations.set(client.actorId, client.itemGeneration);
      const rawDialogue = this.#readDialogue(client.actorId);
      const dialogue =
        rawDialogue === null
          ? null
          : cloneHostData(rawDialogue, { maxNodes: 10000, maxDepth: 8, maxBytes: 262144 });
      if (dialogue !== null && !validCurrentDialogue(dialogue))
        throw new TypeError('Invalid private dialogue projection');
      frame.dialogue.set(client.actorId, dialogue);
      const rawUpgrade = this.#readUpgrade(client.actorId);
      const upgrade =
        rawUpgrade === null
          ? null
          : cloneHostData(rawUpgrade, { maxNodes: 500, maxDepth: 6, maxBytes: 32768 });
      if (upgrade !== null && !validCurrentUpgrade(upgrade))
        throw new TypeError('Invalid private upgrade projection');
      frame.upgrade.set(client.actorId, upgrade);
      const rawTrade = this.#readTrade(client.actorId);
      const trade = rawTrade === null ? null : cloneHostData(rawTrade, tradeWireLimits);
      if (
        trade !== null &&
        (!isTradeView(trade) || trade.you !== client.actorId || hostWireBytes(trade) > MAX_TRADE_VIEW_BYTES)
      )
        throw new TypeError('Invalid private trade projection');
      frame.trade.set(client.actorId, trade);
      const rawTeamRecovery = this.#readTeamRecovery(client.actorId);
      const teamRecovery =
        rawTeamRecovery === null ? null : cloneHostData(rawTeamRecovery, teamRecoveryWireLimits);
      if (
        teamRecovery !== null &&
        (!isTeamRecoveryView(teamRecovery) ||
          (teamRecovery.closed !== true &&
            (teamRecovery.you !== client.actorId || teamRecovery.floor !== frame.floor.层数)) ||
          hostWireBytes(teamRecovery) > MAX_TEAM_RECOVERY_VIEW_BYTES)
      )
        throw new TypeError('Invalid private team recovery projection');
      frame.teamRecovery.set(client.actorId, teamRecovery);
    }
    if (this.#readWorldEpoch() !== worldEpoch)
      throw new TypeError('Host world changed during private projection');
    return frame;
  }

  #snapshotData(client, frame, rev, continuationOf = null) {
    // These roots already passed this codec and snapshot schema in #readFrame.
    // Compose a bounded immutable envelope without recopying each common floor.
    return cloneHostData(
      {
        protocol: 2,
        rev,
        ...(continuationOf === null ? {} : { continuationOf }),
        ackSeq: client.ackSeq,
        玩家ID: client.actorId,
        floor: frame.floor,
        settings: client.recipeKnowledge
          ? client.gameSetup
            ? frame.settings
            : frame.recipeSettings
          : client.gameSetup
            ? frame.gameSetupSettings
            : frame.legacySettings,
        players: frame.players,
        self: frame.self.get(client.actorId),
      },
      { reuseCertifiedSubtrees: true },
    );
  }

  #dialoguePacket(client, frame, rev, snapshot = false) {
    const current = frame.dialogue.get(client.actorId) ?? null;
    const previous = client.previousDialogue;
    if (snapshot ? current === null : hostStateKey(current) === hostStateKey(previous)) return null;
    const payload =
      current ??
      (previous && {
        type: previous.type,
        sessionId: previous.sessionId,
        stepRevision: previous.stepRevision,
        closed: true,
      });
    if (!payload) return null;
    const data = cloneHostData({ ...payload, protocol: 2, rev }, { maxBytes: 262144 });
    const problem = validateServerMessage('openUI', data);
    if (problem) throw new TypeError(problem);
    return Object.freeze({ event: 'openUI', data });
  }

  #upgradePacket(client, frame, rev, snapshot = false) {
    const current = frame.upgrade.get(client.actorId) ?? null;
    const previous = client.previousUpgrade;
    if (snapshot ? current === null : hostStateKey(current) === hostStateKey(previous)) return null;
    const payload =
      current ??
      (previous && {
        type: 'upgrade',
        phaseId: previous.phaseId,
        sessionId: previous.sessionId,
        closed: true,
      });
    if (!payload) return null;
    const data = cloneHostData({ ...payload, protocol: 2, rev }, { maxBytes: 32768 });
    const problem = validateServerMessage('startUpgradePhase', data);
    if (problem) throw new TypeError(problem);
    return Object.freeze({ event: 'startUpgradePhase', data });
  }

  #petPackets(client, frame, rev, snapshot = false) {
    const current = frame.pet.get(client.actorId) ?? null,
      previous = client.previousPet;
    if (
      snapshot
        ? current === null && previous === null
        : hostStateKey(current) === hostStateKey(previous) &&
          client.previousPetGeneration === frame.petGenerations.get(client.actorId)
    )
      return [];
    const payloads = [];
    if (previous && (current === null || current.sessionId !== previous.sessionId))
      payloads.push({
        type: 'pet',
        ...(client.petManagement ? { viewVersion: 2 } : {}),
        sessionId: previous.sessionId,
        id: previous.id,
        closed: true,
      });
    if (current) payloads.push(current);
    return payloads.map((payload) => {
      const data = cloneHostData(
        { ...payload, protocol: 2, rev },
        client.petManagement ? petManagementReceiptLimits : petManagementWireLimits,
      );
      if (validateServerMessage('openUI', data)) throw new TypeError('Invalid private pet packet');
      return Object.freeze({ event: 'openUI', data });
    });
  }

  #itemInteractionPackets(client, frame, rev, snapshot = false) {
    const current = frame.itemInteractions.get(client.actorId) ?? [],
      previous = client.previousItemInteractions;
    if (
      !snapshot &&
      hostStateKey(current) === hostStateKey(previous) &&
      client.previousItemGeneration === frame.itemGenerations.get(client.actorId)
    )
      return [];
    const payloads = previous
      .filter(
        (old) =>
          !current.some(
            (view) => view.type === old.type && view.sessionId === old.sessionId && view.id === old.id,
          ),
      )
      .map((old) => ({ type: old.type, sessionId: old.sessionId, id: old.id, closed: true }));
    payloads.push(...current);
    return payloads.map((payload) => {
      const data = cloneHostData({ ...payload, protocol: 2, rev }, itemInteractionWireLimits);
      if (validateServerMessage('openUI', data))
        throw new TypeError('Invalid private item interaction packet');
      return Object.freeze({ event: 'openUI', data });
    });
  }

  #tradePacket(client, frame, rev, snapshot = false) {
    const current = frame.trade.get(client.actorId) ?? null;
    const previous = client.previousTrade;
    if (snapshot ? current === null : hostStateKey(current) === hostStateKey(previous)) return null;
    const payload =
      current ??
      (previous && {
        type: 'trade',
        offerId: previous.offerId,
        offerRevision: previous.offerRevision,
        you: client.actorId,
        closed: true,
        reason: 'closed',
      });
    if (!payload) return null;
    const data = cloneHostData({ ...payload, protocol: 2, rev }, tradeWireLimits);
    const problem = validateServerMessage('tradeRequest', data);
    if (problem) throw new TypeError(problem);
    if (hostWireBytes(data) > MAX_TRADE_VIEW_BYTES)
      throw new RangeError('Private trade message byte limit exceeded');
    return Object.freeze({ event: 'tradeRequest', data });
  }

  #teamRecoveryPackets(client, frame, rev, snapshot = false) {
    const current = frame.teamRecovery.get(client.actorId) ?? null;
    const previous = client.previousTeamRecovery;
    if (current && previous && current.sessionId === previous.sessionId && current.type !== previous.type)
      throw new TypeError('A team recovery session cannot change its policy type');
    // A full recovery snapshot cancels old client UI on commit. Only the current
    // active proposal is replayed afterwards, never a historical closed receipt.
    if (
      snapshot
        ? current === null || current.closed === true
        : hostStateKey(current) === hostStateKey(previous)
    )
      return [];
    const payloads = [];
    if (
      !snapshot &&
      previous &&
      previous.closed !== true &&
      (current === null || current.sessionId !== previous.sessionId)
    )
      payloads.push({
        type: previous.type,
        sessionId: previous.sessionId,
        proposalRevision: previous.proposalRevision,
        closed: true,
      });
    if (current) payloads.push(current);
    return payloads.map((payload) => {
      const data = cloneHostData({ ...payload, protocol: 2, rev }, teamRecoveryWireLimits);
      const problem = validateServerMessage('openUI', data);
      if (problem) throw new TypeError(problem);
      if (hostWireBytes(data) > MAX_TEAM_RECOVERY_VIEW_BYTES)
        throw new RangeError('Private team recovery message byte limit exceeded');
      return Object.freeze({ event: 'openUI', data });
    });
  }

  async #refresh(force = false) {
    this.#captureToken = {};
    force ||= this.#movesAwaitingPublication;
    this.#movesAwaitingPublication = false;
    clearTimeout(this.#movePublicationTimer);
    this.#movePublicationTimer = null;
    try {
      return await this.#refreshUnchecked(force);
    } catch (error) {
      this.#report(error);
      // Recovery snapshots may adopt the changed native world at the old clock. No old projection
      // at that clock may then be replayed as if it described the newly recovered world.
      while (this.#logLength) this.#evict();
      this.#frame = null;
      for (const client of this.#clients.values()) {
        const announce = client.ready && !client.faultAnnounced;
        client.ready = false;
        client.previousDialogue = null;
        client.previousPet = null;
        client.previousItemInteractions = [];
        client.previousUpgrade = null;
        client.previousTrade = null;
        client.previousTeamRecovery = null;
        if (announce) {
          client.faultAnnounced = true;
          void this.#deliverQueued(
            client,
            'resyncRequired',
            cloneHostData({ protocol: 2, reason: 'STATE_PUBLICATION_FAILED' }),
          );
        }
      }
      throw error;
    } finally {
      if (this.#movePublicationInterval > 0) this.#lastCaptureAt = this.#now();
    }
  }

  async #refreshUnchecked(force = false) {
    if (this.#disposed) return null;
    const frame = await this.#readFrame();
    if (this.#disposed) return null;
    const ready = [...this.#clients.values()].filter((client) => client.ready && client.negotiated);
    // A new native world can have the same floor number, seed and wire metadata.
    // This private commit identity is independent of proposal/vote admission epochs.
    const worldChanged = this.#frame !== null && this.#frame.worldEpoch !== frame.worldEpoch;
    const floor = worldChanged ? { full: true, world: null } : diffHostFloor(this.#frame?.floor, frame.floor);
    const settingsChanged =
      this.#frame && hostStateKey(this.#frame.settings) !== hostStateKey(frame.settings);
    const playersChanged = !this.#frame || hostStateKey(this.#frame.players) !== hostStateKey(frame.players);
    const privateChanged = ready.some(
      (client) => hostStateKey(client.previous) !== hostStateKey(frame.self.get(client.actorId)),
    );
    const dialogueChanged = ready.some(
      (client) => hostStateKey(client.previousDialogue) !== hostStateKey(frame.dialogue.get(client.actorId)),
    );
    const upgradeChanged = ready.some(
      (client) => hostStateKey(client.previousUpgrade) !== hostStateKey(frame.upgrade.get(client.actorId)),
    );
    const petChanged = ready.some(
      (client) =>
        hostStateKey(client.previousPet) !== hostStateKey(frame.pet.get(client.actorId)) ||
        client.previousPetGeneration !== frame.petGenerations.get(client.actorId),
    );
    const itemInteractionsChanged = ready.some(
      (client) =>
        hostStateKey(client.previousItemInteractions) !==
          hostStateKey(frame.itemInteractions.get(client.actorId)) ||
        client.previousItemGeneration !== frame.itemGenerations.get(client.actorId),
    );
    const tradeChanged = ready.some(
      (client) => hostStateKey(client.previousTrade) !== hostStateKey(frame.trade.get(client.actorId)),
    );
    const teamRecoveryChanged = ready.some(
      (client) =>
        hostStateKey(client.previousTeamRecovery) !== hostStateKey(frame.teamRecovery.get(client.actorId)),
    );
    if (
      (!ready.length && !worldChanged) ||
      (!force &&
        !floor.full &&
        !floor.world &&
        !settingsChanged &&
        !playersChanged &&
        !privateChanged &&
        !dialogueChanged &&
        !upgradeChanged &&
        !petChanged &&
        !itemInteractionsChanged &&
        !tradeChanged &&
        !teamRecoveryChanged)
    ) {
      this.#frame = frame;
      return frame;
    }
    if (!counter(this.#revision + 1)) throw new RangeError('Host revision exhausted');
    const rev = this.#revision + 1,
      messages = new Map();
    // Prepare at most one public delta for each wire format in this publication.
    let completeWorld, compactWorld;
    for (const client of ready) {
      let event, data;
      if (
        floor.full ||
        settingsChanged ||
        !client.previous ||
        (Object.hasOwn(floor.world ?? {}, '挑战状态列表') && !client.challengeState)
      ) {
        event = 'stateSnapshot';
        const continuous =
          this.#frame &&
          !worldChanged &&
          client.previous &&
          this.#frame.floor.层数 === frame.floor.层数 &&
          this.#frame.floor.地图数据.地牢生成方式 === frame.floor.地图数据.地牢生成方式;
        data = this.#snapshotData(client, frame, rev, continuous ? this.#revision : null);
      } else {
        const self = {};
        for (const [key, value] of Object.entries(frame.self.get(client.actorId)))
          if (hostStateKey(client.previous[key]) !== hostStateKey(value)) self[key] = value;
        event = 'stateUpdate';
        let worldUpdate;
        if (floor.world) {
          if (client.compactMonsters) {
            if (!compactWorld) {
              const previous = this.#frame.floor.地图数据.序列化怪物列表;
              const slots = floor.world.活跃怪物.map((record, index) =>
                // Timed monster references are validated against the records on the wire.
                !Object.hasOwn(record.配置, '混沌裂隙') &&
                previous[index] &&
                (record === previous[index] || hostStateKey(record) === hostStateKey(previous[index]))
                  ? null
                  : record,
              );
              compactWorld = cloneHostData({ ...floor.world, 活跃怪物: slots }, { reuseCertifiedSubtrees: true });
            }
            worldUpdate = compactWorld;
          } else {
            completeWorld ??= cloneHostData(floor.world, { reuseCertifiedSubtrees: true });
            worldUpdate = completeWorld;
          }
        }
        data = cloneHostData(
          {
            protocol: 2,
            rev,
            ackSeq: client.ackSeq,
            self,
            ...(worldUpdate ? { world: worldUpdate } : {}),
            ...(playersChanged ? { players: frame.players } : {}),
          },
          { reuseCertifiedSubtrees: true },
        );
      }
      const problem = validateStateMessage(event, data, { allowMonsterReuse: client.compactMonsters });
      if (problem) throw new TypeError(problem);
      const dialogue = this.#dialoguePacket(client, frame, rev, event === 'stateSnapshot');
      const upgrade = this.#upgradePacket(client, frame, rev, event === 'stateSnapshot');
      const pet = this.#petPackets(client, frame, rev, event === 'stateSnapshot');
      const itemInteractions = this.#itemInteractionPackets(client, frame, rev, event === 'stateSnapshot');
      const trade = this.#tradePacket(client, frame, rev, event === 'stateSnapshot');
      let teamRecovery = this.#teamRecoveryPackets(client, frame, rev);
      if (event === 'stateSnapshot' && !teamRecovery.length)
        teamRecovery = this.#teamRecoveryPackets(client, frame, rev, true);
      messages.set(
        client,
        Object.freeze([
          { event, data },
          ...(dialogue ? [dialogue] : []),
          ...(upgrade ? [upgrade] : []),
          ...pet,
          ...itemInteractions,
          ...(trade ? [trade] : []),
          ...teamRecovery,
        ]),
      );
    }
    // Freeze all recipient projections and the log BEFORE any synchronous transport callback can run.
    this.#revision = rev;
    // Room metadata (e.g. solving a box puzzle) is not a new action-admission floor.
    if (worldChanged || !this.#frame || this.#frame.floor.层数 !== frame.floor.层数)
      this.#floorRevision = rev;
    this.#frame = frame;
    for (const client of ready) {
      client.previous = frame.self.get(client.actorId);
      client.previousDialogue = frame.dialogue.get(client.actorId);
      client.previousUpgrade = frame.upgrade.get(client.actorId);
      client.previousPet = frame.pet.get(client.actorId);
      client.previousPetGeneration = frame.petGenerations.get(client.actorId);
      client.previousItemInteractions = frame.itemInteractions.get(client.actorId);
      client.previousItemGeneration = frame.itemGenerations.get(client.actorId);
      client.previousTrade = frame.trade.get(client.actorId);
      client.previousTeamRecovery = frame.teamRecovery.get(client.actorId);
      client.floorRevision = this.#floorRevision;
    }
    this.#append(rev, messages);
    for (const [client, packets] of messages) {
      const delivery = this.#deliverPacketsQueued(client, packets),
        settled = delivery.then((ok) => {
          if (!ok && this.#current(client) && !client.suspended) frame.failedDeliveries.add(client.token);
          return ok;
        });
      void settled.catch((error) => this.#report(error));
    }
    return frame;
  }

  async #snapshot(client) {
    if (!this.#current(client) || !client.negotiated) return refusal('GONE');
    const frame = await this.#refresh();
    if (!this.#current(client) || client.suspended || !client.negotiated || !frame) return refusal('GONE');
    const revision = this.#revision;
    const data = this.#snapshotData(client, frame, revision);
    const dialogue = this.#dialoguePacket(client, frame, revision, true);
    const upgrade = this.#upgradePacket(client, frame, revision, true);
    const trade = this.#tradePacket(client, frame, revision, true);
    const teamRecovery = this.#teamRecoveryPackets(client, frame, revision, true);
    const pet = this.#petPackets(client, frame, revision, true);
    const itemInteractions = this.#itemInteractionPackets(client, frame, revision, true);
    const packets = [
      { event: 'stateSnapshot', data },
      ...(dialogue ? [dialogue] : []),
      ...(upgrade ? [upgrade] : []),
      ...(trade ? [trade] : []),
      ...teamRecovery,
      ...pet,
      ...itemInteractions,
    ];
    client.previous = frame.self.get(client.actorId);
    client.previousDialogue = frame.dialogue.get(client.actorId);
    client.previousUpgrade = frame.upgrade.get(client.actorId);
    client.previousPet = frame.pet.get(client.actorId);
    client.previousPetGeneration = frame.petGenerations.get(client.actorId);
    client.previousItemInteractions = frame.itemInteractions.get(client.actorId);
    client.previousItemGeneration = frame.itemGenerations.get(client.actorId);
    client.previousTrade = frame.trade.get(client.actorId);
    client.previousTeamRecovery = frame.teamRecovery.get(client.actorId);
    client.floorRevision = this.#floorRevision;
    client.ready = true;
    client.faultAnnounced = false;
    return {
      deliveryResult: this.#deliverPacketsQueued(client, packets).then((ok) => ({ ok, revision })),
    };
  }

  #evict() {
    if (!this.#logLength) return;
    const entry = this.#log[this.#logHead];
    this.#logBytes -= entry.bytes;
    this.#log[this.#logHead] = undefined;
    this.#logHead = (this.#logHead + 1) % this.#limits.maxLog;
    this.#logLength--;
  }
  #append(rev, messages) {
    let bytes = 0;
    for (const packets of messages.values()) for (const packet of packets) bytes += hostPacketBytes(packet);
    if (bytes > this.#limits.maxLogBytes) {
      while (this.#logLength) this.#evict();
      return;
    }
    while (this.#logLength >= this.#limits.maxLog || this.#logBytes + bytes > this.#limits.maxLogBytes)
      this.#evict();
    // A journal key must not keep a retired connection's entire private graph/result ledger alive.
    const projections = new Map([...messages].map(([client, packets]) => [client.token, packets]));
    this.#log[(this.#logHead + this.#logLength) % this.#limits.maxLog] = Object.freeze({
      rev,
      messages: projections,
      bytes,
    });
    this.#logLength++;
    this.#logBytes += bytes;
  }
  #since(client, from) {
    if (!counter(from) || from > this.#revision) return null;
    if (from === this.#revision) return [];
    const packets = [];
    let expected = from + 1;
    for (let i = 0; i < this.#logLength; i++) {
      const entry = this.#log[(this.#logHead + i) % this.#limits.maxLog];
      if (entry.rev < expected) continue;
      const projected = entry.messages.get(client.token);
      if (entry.rev !== expected || !projected) return null;
      packets.push(...projected);
      expected++;
    }
    return expected === this.#revision + 1 ? packets : null;
  }
  async #resync(client, from) {
    if (!this.#current(client) || !client.negotiated) return refusal('NOT_READY');
    if (this.#movesAwaitingPublication) await this.#refresh();
    const packets = client.ready ? this.#since(client, from) : null;
    if (packets) {
      const revision = this.#revision;
      return {
        deliveryResult: this.#deliverPacketsQueued(client, packets).then((ok) => ({
          ok,
          revision,
          replayed: packets.length,
        })),
      };
    }
    return this.#snapshot(client);
  }

  publish() {
    return this.#enqueue(() => this.#refresh());
  }

  /** Trusted local input/tick entry; it shares the wire executor's queue and publication boundary. */
  run(task) {
    if (typeof task !== 'function') return Promise.reject(new TypeError('A trusted host task is required'));
    return this.#enqueue(async () => {
      let result, error;
      try {
        result = await task();
      } catch (failure) {
        error = failure;
      }
      await this.#refresh();
      if (error) throw error;
      return result;
    });
  }

  /** Directed side messages are serialized on the same queue and stamped AFTER the referenced state. */
  notify(actorId, event, input) {
    if (!sideEvents.has(event)) return Promise.resolve(refusal('UNSUPPORTED_EVENT'));
    const client = this.#actors.get(actorId);
    if (!client) return Promise.resolve(refusal('GONE'));
    let payload;
    try {
      payload = cloneHostData(input, { omitUndefined: true, maxBytes: 262144 });
    } catch (error) {
      this.#report(error);
      return Promise.resolve(refusal('INVALID'));
    }
    return this.#enqueue(async () => {
      await this.#refresh();
      if (!this.#current(client) || !client.ready) return refusal('GONE');
      const data = cloneHostData({ ...payload, protocol: 2, rev: this.#revision });
      if (validateServerMessage(event, data)) return refusal('INVALID');
      // Keep bounded same-revision UI replay with its original state, not a reconstructed current view.
      if (this.#logLength) {
        const index = (this.#logHead + this.#logLength - 1) % this.#limits.maxLog;
        const entry = this.#log[index],
          prior = entry.messages.get(client.token);
        if (entry.rev === this.#revision && prior && prior.length < 65) {
          const messages = new Map(entry.messages);
          messages.set(client.token, Object.freeze([...prior, Object.freeze({ event, data })]));
          const bytes = hostWireBytes({ event, data });
          if (entry.bytes + bytes <= this.#limits.maxLogBytes) {
            this.#log[index] = Object.freeze({ rev: entry.rev, messages, bytes: entry.bytes + bytes });
            this.#logBytes += bytes;
            while (this.#logBytes > this.#limits.maxLogBytes) this.#evict();
          }
        }
      }
      return { delivery: this.#deliverQueued(client, event, data), revision: this.#revision };
    }).then(async (result) => result?.delivery
      ? { ok: await result.delivery, revision: result.revision }
      : result);
  }

  /** Directed feedback shares one FIFO slot/capture; recipients never get rebound after admission. */
  notifyBatch(items) {
    if (this.#disposed) return Promise.resolve(refusal('CLOSED'));
    if (
      !Array.isArray(items) ||
      items.length > 512 ||
      Object.getPrototypeOf(items) !== Array.prototype ||
      Reflect.ownKeys(items).length !== items.length + 1
    )
      return Promise.resolve(refusal('INVALID'));
    const results = new Array(items.length),
      admitted = [];
    let totalBytes = 0;
    for (let index = 0; index < items.length; index++) {
      const element = Object.getOwnPropertyDescriptor(items, String(index));
      const item = element && Object.hasOwn(element, 'value') ? element.value : null;
      if (!item || ![Object.prototype, null].includes(Object.getPrototypeOf(item))) {
        results[index] = refusal('INVALID');
        continue;
      }
      const descriptors = Object.getOwnPropertyDescriptors(item),
        keys = Reflect.ownKeys(descriptors);
      if (
        keys.length !== 3 ||
        !['actorId', 'event', 'input'].every(
          (key) => descriptors[key]?.enumerable && Object.hasOwn(descriptors[key], 'value'),
        )
      ) {
        results[index] = refusal('INVALID');
        continue;
      }
      const actorId = descriptors.actorId.value,
        event = descriptors.event.value;
      if (!sideEvents.has(event)) {
        results[index] = refusal('UNSUPPORTED_EVENT');
        continue;
      }
      const client = this.#actors.get(actorId);
      if (!client) {
        results[index] = refusal('GONE');
        continue;
      }
      const token = client.token,
        delivery = client.delivery;
      try {
        const payload = cloneHostData(descriptors.input.value, { omitUndefined: true, maxBytes: 262144 });
        const bytes = hostWireBytes(payload);
        if (totalBytes + bytes > 4 * 1024 * 1024) {
          results[index] = refusal('INVALID');
          continue;
        }
        totalBytes += bytes;
        admitted.push({ index, actorId, event, client, token, delivery, payload });
      } catch (error) {
        this.#report(error);
        results[index] = refusal('INVALID');
      }
    }
    const result = () =>
      Object.freeze({
        ok: results.every((item) => item?.ok === true),
        revision: this.#revision,
        results: Object.freeze(results.slice()),
      });
    if (!admitted.length) return Promise.resolve(result());
    // Combat logs queued by a tick or an action normally run just after its
    // publication. Only a capture begun after admission covers this feedback.
    const admittedCapture = this.#captureToken;
    return this.#enqueue(async () => {
      if (!this.#frame || this.#movesAwaitingPublication || this.#captureToken === admittedCapture)
        await this.#refresh();
      const pendingDeliveries = [], revision = this.#revision;
      const batches = [], byClient = new Map();
      for (const item of admitted) {
        const { index, actorId, event, client, token, delivery, payload } = item;
        if (
          !this.#current(client) ||
          this.#actors.get(actorId) !== client ||
          client.token !== token ||
          client.delivery !== delivery ||
          delivery.signal.aborted ||
          !client.ready ||
          !client.negotiated ||
          client.suspended
        ) {
          results[index] = refusal('GONE');
          continue;
        }
        let data;
        try {
          data = cloneHostData({ ...payload, protocol: 2, rev: this.#revision });
          if (validateServerMessage(event, data)) {
            results[index] = refusal('INVALID');
            continue;
          }
        } catch (error) {
          this.#report(error);
          results[index] = refusal('INVALID');
          continue;
        }
        // The same token-keyed UI ledger and exact limits as notify(), not a second replay journal.
        // Check each receiver immediately before its append/delivery, including reentrant retirement.
        if (this.#logLength) {
          const logIndex = (this.#logHead + this.#logLength - 1) % this.#limits.maxLog;
          const entry = this.#log[logIndex],
            prior = entry.messages.get(token);
          if (entry.rev === this.#revision && prior && prior.length < 65) {
            const messages = new Map(entry.messages);
            messages.set(token, Object.freeze([...prior, Object.freeze({ event, data })]));
            const bytes = hostWireBytes({ event, data });
            if (entry.bytes + bytes <= this.#limits.maxLogBytes) {
              this.#log[logIndex] = Object.freeze({ rev: entry.rev, messages, bytes: entry.bytes + bytes });
              this.#logBytes += bytes;
              while (this.#logBytes > this.#limits.maxLogBytes) this.#evict();
            }
          }
        }
        // Combat can emit more feedback than the number of delivery slots. Reserve
        // one slot per worker recipient, keeping the individual packets in order.
        // A local synchronous transport also observes order across recipients.
        let batch = this.#deliveryBoundary === null ? batches.at(-1) : byClient.get(client);
        if (!batch || batch.client !== client) {
          batch = { client, delivery, entries: [] };
          batches.push(batch);
          byClient.set(client, batch);
        }
        batch.entries.push({ event, data, index });
      }
      for (const { client, delivery, entries } of batches) {
        const send = async () => {
          const immediate = [];
          for (const { event, data, index } of entries) {
            if (!this.#current(client) || client.delivery !== delivery || delivery.signal.aborted ||
                client.suspended || !client.ready) break;
            const sent = this.#deliver(client, event, data).then((ok) => {
              results[index] = { ok, revision };
            });
            if (this.#deliveryBoundary === null) immediate.push(sent);
            else await sent;
          }
          await Promise.all(immediate);
          return true;
        };
        pendingDeliveries.push(this.#queueClientDelivery(client, send).then(() => {
          for (const { index } of entries) results[index] ??= refusal('GONE');
        }));
      }
      return { pendingDeliveries };
    }).then(async (queued) => {
      if (!queued?.pendingDeliveries) return queued;
      await Promise.all(queued.pendingDeliveries);
      return result();
    });
  }

  /** Public party events use one queue slot/capture, rather than recapturing a whole floor per peer. */
  broadcast(event, input, { excludeActorId = null } = {}) {
    if (!sideEvents.has(event)) return Promise.resolve(refusal('UNSUPPORTED_EVENT'));
    let payload;
    try {
      payload = cloneHostData(input, { omitUndefined: true, maxBytes: 262144 });
    } catch (error) {
      this.#report(error);
      return Promise.resolve(refusal('INVALID'));
    }
    return this.#enqueue(async () => {
      await this.#refresh();
      const data = cloneHostData({ ...payload, protocol: 2, rev: this.#revision });
      if (validateServerMessage(event, data)) return refusal('INVALID');
      const receivers = [...this.#clients.values()].filter(
        (client) => client.ready && client.actorId !== excludeActorId,
      );
      const packet = Object.freeze({ event, data });
      if (this.#logLength) {
        const index = (this.#logHead + this.#logLength - 1) % this.#limits.maxLog,
          entry = this.#log[index];
        if (entry.rev === this.#revision) {
          const messages = new Map(entry.messages);
          let extra = 0;
          for (const client of receivers) {
            const prior = messages.get(client.token);
            if (!prior || prior.length >= 65) continue;
            const bytes = hostWireBytes(packet);
            if (entry.bytes + extra + bytes > this.#limits.maxLogBytes) break;
            messages.set(client.token, Object.freeze([...prior, packet]));
            extra += bytes;
          }
          this.#log[index] = Object.freeze({ rev: entry.rev, messages, bytes: entry.bytes + extra });
          this.#logBytes += extra;
          while (this.#logBytes > this.#limits.maxLogBytes) this.#evict();
        }
      }
      for (const client of receivers) this.#deliverQueued(client, event, data);
      return { ok: true, revision: this.#revision };
    });
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    clearTimeout(this.#movePublicationTimer);
    this.#movePublicationTimer = null;
    this.#movesAwaitingPublication = false;
    this.#captureHold?.release();
    for (const client of this.#clients.values()) {
      client.delivery.abort();
      client.ready = false;
      client.previous = null;
      client.previousTrade = null;
      client.previousTeamRecovery = null;
      client.records.clear();
      client.finished = [];
      client.finishedHead = 0;
    }
    this.#clients.clear();
    this.#actors.clear();
    this.#frame = null;
    while (this.#logLength) this.#evict();
    // Release work that has not started immediately. An already-running irreversible executor is
    // not cancelled or rolled back; its old connection still cannot receive any later result.
    const queued = this.#queue.slice(this.#head);
    this.#queue = [];
    this.#head = 0;
    for (const task of queued) task.resolve(refusal('CLOSED'));
  }
}
