import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { cloneHostData, hostStateKey } from '../features/network/host-state-data.js';
import {
  findDialogueNode,
  resolveDialogueSubmission,
  applyDialogueOption,
} from '../features/dialogue/session.js';
import { runDialogueActions } from '../features/dialogue/actions.js';
import { supportsWorldActorDialogueItemClass } from './world-actor-dialogue-actions.js';
import {
  getRegisteredDialogueActionCapabilityProvider,
  resolveDialogueActionPorts,
} from './player-dialogue-action-selectors.js';
import {
  getRegisteredDialogueWorldCapabilityProvider,
  dialogueWorldProviderCapabilityNames,
  resolveDialogueWorldPorts,
} from './player-dialogue-world-selectors.js';
import { isWorldSwitchBusy } from './world-actor-switches.js';
import { isWorldTimerBusy } from './world-timer-context.js';
import { isWorldObstacleBusy, hasActorObstaclePlacement } from './world-actor-obstacles.js';
import { isWorldBombBusy } from './world-actor-bombs.js';
import { isWorldConsumableBusy } from './world-actor-consumables.js';
import { isWorldSeedBusy } from './world-actor-seeds.js';
import { isWorldCleansingBusy, hasWorldActorCleansing } from './world-actor-cleansing-stone.js';
import { isWorldShrineBusy, hasWorldActorShrine } from './world-actor-shrine.js';
import { isWorldAltarBusy, hasWorldActorAltar } from './world-actor-altars.js';
import { isWorldSpringWaterBusy } from './world-actor-spring-water.js';
import { hasWorldActorShop } from './world-actor-shop.js';
import { hasWorldActorFusion } from './world-actor-fusion.js';
import { hasWorldActorRepair } from './world-actor-repair.js';
import { hasWorldActorWish } from './world-actor-wishing-well.js';
import { hasWorldUpgrade } from './world-actor-upgrade.js';
import { createWorldActorMobilityTraversal } from './world-actor-mobility-traversal.js';
import {
  cancelWorldActorFeeNpc,
  currentFeeNpcSource,
  cancelWorldFeeNpcHost,
  hasWorldActorFeeNpc,
  hasWorldFeeNpcs,
  isWorldFeeNpcBusy,
  peekWorldActorFeeNpcInteraction,
  sweepWorldActorFeeNpc,
  sweepWorldFeeNpcs,
} from './world-actor-fee-npc.js';

// Live cursors and capabilities stay private. Only explicit checkpoint DTOs retain session data.
const sessions = new WeakMap(),
  indexes = new WeakMap(),
  sequences = new WeakMap();
const actionScopes = new WeakMap(),
  closedSessions = new WeakMap(),
  busy = new WeakMap();
const watched = new WeakSet(),
  disposed = new WeakSet(),
  restoredHosts = new WeakSet();
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const text = (value, limit) => typeof value === 'string' && value.length <= limit;
const id = (value) => text(value, 256) && value.length > 0;
const refused = (code) => ({ used: false, code });
const configLimits = Object.freeze({ maxNodes: 20000, maxDepth: 24, maxBytes: 1024 * 1024 });
const checkpointLimits = Object.freeze({ maxNodes: 4000000, maxDepth: 64, maxBytes: 64 * 1024 * 1024 });
const nativeMap = (value) =>
  value instanceof Map &&
  Object.getPrototypeOf(value) === Map.prototype &&
  value.get === Map.prototype.get &&
  value.set === Map.prototype.set &&
  value.has === Map.prototype.has &&
  value.entries === Map.prototype.entries;
const npcType = (runtime) => Object.getOwnPropertyDescriptor(runtime.types, '自定义NPC')?.value;

export function isNativeDialogueNpc(runtime, npc) {
  const Type = npcType(runtime),
    prototype = Type?.prototype;
  return (
    typeof Type === 'function' &&
    !!npc &&
    Object.getPrototypeOf(npc) === prototype &&
    npc.尝试互动 === prototype.尝试互动 &&
    npc.使用 === prototype.使用 &&
    nativeMap(npc.自定义数据)
  );
}

function actionsValid(runtime, actions) {
  return (
    actions == null ||
    (Array.isArray(actions) &&
      actions.length <= 64 &&
      actions.every(
        (action) =>
          action !== null &&
          typeof action === 'object' &&
          !Array.isArray(action) &&
          ['giveItem', 'toggleSwitch', 'selfDestruct'].includes(action.type) &&
          (action.type !== 'giveItem' ||
            !action.itemClass ||
            (text(action.itemClass, 256) && supportsWorldActorDialogueItemClass(runtime, action.itemClass))),
      ))
  );
}
function configurationValid(runtime, configuration) {
  const next = (value) => value === undefined || value === null || text(value, 256);
  return (
    Array.isArray(configuration) &&
    configuration.length <= 512 &&
    configuration.every(
      (node) =>
        node !== null &&
        typeof node === 'object' &&
        !Array.isArray(node) &&
        id(node.id) &&
        (node.text == null || text(node.text, 16384)) &&
        next(node.nextId) &&
        next(node.defaultNextId) &&
        actionsValid(runtime, node.actions) &&
        actionsValid(runtime, node.defaultActions) &&
        (node.inputType == null || text(node.inputType, 256)) &&
        (node.options == null ||
          (Array.isArray(node.options) &&
            node.options.length <= 64 &&
            node.options.every(
              (option) =>
                option !== null &&
                typeof option === 'object' &&
                !Array.isArray(option) &&
                text(option.text, 1024) &&
                next(option.nextId) &&
                actionsValid(runtime, option.actions),
            ))) &&
        (node.branches == null ||
          (Array.isArray(node.branches) &&
            node.branches.length <= 64 &&
            node.branches.every(
              (branch) =>
                branch !== null &&
                typeof branch === 'object' &&
                !Array.isArray(branch) &&
                (branch.match === undefined || branch.match === null || text(branch.match, 4096)) &&
                next(branch.nextId) &&
                actionsValid(runtime, branch.actions),
            ))),
    )
  );
}

function dataSnapshot(data) {
  if (!nativeMap(data) || data.size > 512) throw new TypeError('Invalid native dialogue data');
  return cloneHostData([...Map.prototype.entries.call(data)], configLimits);
}
function flagSnapshot(npc) {
  return ['名称', '类型', '能否拾起', '是否正常物品', '是否隐藏', '强化', '阻碍怪物'].map((key) => {
    const field = Object.getOwnPropertyDescriptor(npc, key);
    if (!field || !Object.hasOwn(field, 'value')) throw new TypeError('Invalid native dialogue NPC field');
    return [key, field.value];
  });
}
function graphCurrent(record, ignoreCell = false) {
  const { runtime, actor, npc, world } = record;
  try {
    return (
      sessions.get(actor) === record &&
      !runtime.disposed &&
      !disposed.has(runtime) &&
      !runtime.state.network?.联机模式 &&
      isWorldActor(runtime, actor) &&
      runtime.players === record.directory &&
      runtime.state === record.state &&
      runtime.state.game === record.game &&
      runtime.state.world === world &&
      runtime.data === record.runtimeData &&
      runtime.types === record.types &&
      runtime.nativeHost === record.host &&
      !record.host?.closed &&
      world.地牢 === record.dungeon &&
      world.当前层数 === record.floor &&
      world.地牢大小 === record.size &&
      record.dungeon[record.y] === record.row &&
      record.row[record.x] === record.cell &&
      (ignoreCell ||
        (record.tombstone
          ? record.cell.关联物品 === null || record.cell.关联物品 === record.tombstone.occupant
          : record.cell.关联物品 === npc)) &&
      actor.id === record.actorId &&
      actor.position === record.position &&
      actor.position.x === record.origin.x &&
      actor.position.y === record.origin.y &&
      actor.inventory === record.inventory &&
      nativeMap(record.inventory) &&
      actor.equipment === record.equipment &&
      nativeMap(record.equipment) &&
      actor.attributes === record.attributes &&
      actor.initialAttributes === record.initial &&
      actor.permanentBuffs === record.permanent &&
      actor.attributes.当前生命值 > 0 &&
      counter(actor.attributes.允许移动) &&
      (!record.locked || actor.attributes.允许移动 > 0) &&
      itemDomainsFor(runtime, actor) === record.domains &&
      isNativeDialogueNpc(runtime, npc) &&
      npcType(runtime) === record.npcType &&
      Object.getPrototypeOf(npc) === record.prototype &&
      npc.尝试互动 === record.interact &&
      npc.使用 === record.use &&
      npc.自定义数据 === record.data &&
      npc.唯一标识 === record.id &&
      npc.x === record.x &&
      npc.y === record.y &&
      getItemOwner(npc) === record.owner &&
      record.flags.every(([key, value]) => Object.is(npc[key], value)) &&
      Map.prototype.get.call(record.data, '对话配置') === record.sourceConfiguration &&
      hostStateKey(dataSnapshot(record.data)) === record.dataKey &&
      getRegisteredDialogueActionCapabilityProvider(runtime, actor) === record.actionProvider &&
      getRegisteredDialogueWorldCapabilityProvider(runtime, actor) === record.worldProvider
    );
  } catch {
    return false;
  }
}
function check(record, ignoreCell = false) {
  if (!graphCurrent(record, ignoreCell))
    throw Object.assign(new TypeError('Dialogue execution owner expired'), { code: 'DIALOGUE_EXPIRED' });
}

function notify(record, data) {
  try {
    record.runtime.events?.emit?.('actor:interaction', { id: record.actor.id, data });
  } catch (error) {
    record.runtime.platform?.console?.warn?.('Dialogue presentation failed', error);
  }
}
function release(record) {
  if (!record.locked) return;
  record.locked = false;
  const field = Object.getOwnPropertyDescriptor(record.attributes, '允许移动');
  if (field && Object.hasOwn(field, 'value') && field.writable && counter(field.value) && field.value > 0)
    record.attributes.允许移动 = field.value - 1;
}
// A carried source has a temporary map reference only for the lifetime of its cursor.
// A downed actor no longer passes graphCurrent, so verify the original item and cell directly.
function releaseCarriedSource(record) {
  if (!record.carried || record.tombstone) return;
  const { runtime, actor, npc, world, cell, x, y } = record;
  if (
    runtime.disposed ||
    disposed.has(runtime) ||
    runtime.state !== record.state ||
    runtime.state.world !== world ||
    runtime.state.game !== record.game ||
    runtime.nativeHost !== record.host ||
    runtime.players !== record.directory ||
    runtime.types !== record.types ||
    runtime.data !== record.runtimeData ||
    world.当前层数 !== record.floor ||
    world.地牢 !== record.dungeon ||
    record.dungeon[y] !== record.row ||
    record.row[x] !== cell ||
    actor.inventory !== record.inventory ||
    !nativeMap(record.inventory) ||
    record.inventory.get(record.id) !== npc ||
    npc.唯一标识 !== record.id ||
    !isNativeDialogueNpc(runtime, npc) ||
    getItemOwner(npc) !== record.owner ||
    npc.x !== x ||
    npc.y !== y ||
    cell.关联物品 !== npc
  )
    return;
  cell.关联物品 = null;
  if (cell.类型 === runtime.data.单元格类型.物品) cell.类型 = null;
}
function finish(record) {
  if (sessions.get(record.actor) !== record) return;
  releaseCarriedSource(record);
  sessions.delete(record.actor);
  indexes.get(record.runtime)?.delete(record);
  actionScopes.delete(record.actor);
  release(record);
  const closed = closedSessions.get(record.actor) ?? new Map();
  closed.set(record.sessionId, new Map(record.consumed));
  while (closed.size > 16) closed.delete(closed.keys().next().value);
  closedSessions.set(record.actor, closed);
  notify(record, {
    type: 'dialogue',
    sessionId: record.sessionId,
    stepRevision: record.stepRevision,
    closed: true,
  });
}

export function isWorldDialogueBusy(runtime) {
  return (busy.get(runtime) ?? 0) > 0 || isWorldFeeNpcBusy(runtime);
}
export function hasWorldDialogues(runtime) {
  return (indexes.get(runtime)?.size ?? 0) > 0 || hasWorldFeeNpcs(runtime);
}
export function hasWorldActorDialogue(runtime, actor) {
  return sessions.get(actor)?.runtime === runtime || hasWorldActorFeeNpc(runtime, actor);
}
export function cancelWorldActorDialogue(runtime, actor, retire = false) {
  cancelWorldActorFeeNpc(runtime, actor, retire);
  const record = sessions.get(actor);
  if (record?.runtime === runtime) finish(record);
  if (retire) closedSessions.delete(actor);
}
export function cancelWorldHostDialogues(runtime, host) {
  cancelWorldFeeNpcHost(runtime, host);
  for (const record of indexes.get(runtime) ?? []) if (record.host === host) finish(record);
}
export function sweepWorldActorDialogue(runtime, actor) {
  sweepWorldActorFeeNpc(runtime, actor);
  const record = sessions.get(actor);
  if (record?.runtime === runtime && !record.busy && !graphCurrent(record)) finish(record);
}
export function sweepWorldDialogues(runtime) {
  sweepWorldFeeNpcs(runtime);
  for (const record of indexes.get(runtime) ?? []) sweepWorldActorDialogue(runtime, record.actor);
}
/** Only the original NPC under this actor can share its re-entry cell. */
export function currentDialogueSource(runtime, actor) {
  const record = sessions.get(actor);
  return record?.runtime === runtime && !record.busy && graphCurrent(record)
    ? record.npc
    : currentFeeNpcSource(runtime, actor);
}
/** Serialization only: a snapshot replay never opens, locks, advances or rewards a session. */
export function peekWorldActorDialogueInteraction(runtime, actor) {
  const record = sessions.get(actor);
  return record?.runtime === runtime && !record.busy && graphCurrent(record)
    ? record.view
    : peekWorldActorFeeNpcInteraction(runtime, actor);
}
export function getWorldActorDialogueInteraction(runtime, actor) {
  sweepWorldActorDialogue(runtime, actor);
  return peekWorldActorDialogueInteraction(runtime, actor);
}

function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = runtime.players.onRemove((actor) => cancelWorldActorDialogue(runtime, actor, true));
  const down = runtime.events?.on?.('actor:down', ({ id }) => {
    if (runtime.players.has(id)) cancelWorldActorDialogue(runtime, runtime.players.require(id));
  });
  const floor = runtime.events?.on?.('team:arrived', () => {
    for (const record of indexes.get(runtime) ?? []) finish(record);
  });
  runtime.onDispose?.(() => {
    disposed.add(runtime);
    for (const record of indexes.get(runtime) ?? []) cancelWorldActorDialogue(runtime, record.actor, true);
    off();
    down?.();
    floor?.();
    watched.delete(runtime);
  });
}
function otherAction(runtime, actor) {
  return (
    isWorldSwitchBusy(runtime) ||
    isWorldTimerBusy(runtime) ||
    isWorldObstacleBusy(runtime) ||
    isWorldBombBusy(runtime) ||
    isWorldConsumableBusy(runtime) ||
    isWorldSeedBusy(runtime) ||
    isWorldCleansingBusy(runtime) ||
    isWorldShrineBusy(runtime) ||
    isWorldAltarBusy(runtime) ||
    isWorldSpringWaterBusy(runtime) ||
    hasActorObstaclePlacement(runtime, actor) ||
    hasWorldActorShop(runtime, actor) ||
    hasWorldActorFusion(runtime, actor) ||
    hasWorldActorRepair(runtime, actor) ||
    hasWorldActorWish(runtime, actor) ||
    hasWorldActorCleansing(runtime, actor) ||
    hasWorldActorShrine(runtime, actor) ||
    hasWorldActorAltar(runtime, actor) ||
    hasWorldUpgrade(runtime, actor) ||
    actor.isGrappling ||
    actor.isTeleporting ||
    actor.isPlacingObstacle ||
    actor.itemTargetHandler ||
    actor.playerAnimation?.正在动画
  );
}
function selectStep(record, nodeId) {
  const node = findDialogueNode(record.configuration, nodeId);
  if (nodeId === 'end' || !node) {
    finish(record);
    return false;
  }
  return installStep(record, node);
}
/** Rendering an already selected cursor is pure: it cannot finish, advance or run node actions. */
function installStep(record, node) {
  const mode = node.inputType === 'text' ? 'input' : node.options?.length ? 'options' : 'continue';
  const choices =
    mode === 'options'
      ? node.options.map((option, index) =>
          Object.freeze({
            id: 'choice:' + record.stepRevision + ':' + index,
            label: option.text,
          }),
        )
      : [];
  record.node = node;
  record.choices = new Map(choices.map((choice, index) => [choice.id, node.options[index]]));
  record.view = Object.freeze({
    type: 'dialogue',
    sessionId: record.sessionId,
    stepRevision: record.stepRevision,
    title: record.title,
    text: node.text ?? '',
    mode,
    choices: Object.freeze(choices),
    ...(mode === 'input' ? { placeholder: '在此输入...' } : {}),
  });
  return true;
}

/** Bind fresh owner/provider references without opening a session or changing its saved lock. */
function createDialogueRecord(
  runtime,
  actor,
  npc,
  configuration,
  parsed,
  {
    title,
    fingerprint,
    flags,
    actionPorts,
    worldPorts,
    sessionId,
    stepRevision,
    consumed = new Map(),
    tombstone = null,
    opening = false,
    locked = false,
    origin = { x: actor.position.x, y: actor.position.y },
  },
) {
  const world = runtime.state.world,
    x = npc.x,
    y = npc.y;
  return {
    runtime,
    actor,
    npc,
    world,
    state: runtime.state,
    game: runtime.state.game,
    directory: runtime.players,
    runtimeData: runtime.data,
    types: runtime.types,
    host: runtime.nativeHost,
    dungeon: world.地牢,
    floor: world.当前层数,
    size: world.地牢大小,
    row: world.地牢[y],
    cell: world.地牢[y][x],
    x,
    y,
    actorId: actor.id,
    id: npc.唯一标识,
    owner: getItemOwner(npc),
    data: npc.自定义数据,
    npcType: npcType(runtime),
    prototype: Object.getPrototypeOf(npc),
    interact: npc.尝试互动,
    use: npc.使用,
    sourceConfiguration: configuration,
    configuration: parsed,
    dataKey: fingerprint,
    flags,
    title,
    attributes: actor.attributes,
    initial: actor.initialAttributes,
    permanent: actor.permanentBuffs,
    inventory: actor.inventory,
    carried: actor.inventory.get(npc.唯一标识) === npc,
    equipment: actor.equipment,
    domains: itemDomainsFor(runtime, actor),
    position: actor.position,
    origin,
    actionProvider: getRegisteredDialogueActionCapabilityProvider(runtime, actor),
    worldProvider: getRegisteredDialogueWorldCapabilityProvider(runtime, actor),
    ports: { actor, world, data: runtime.data, effects: { ...actionPorts, ...worldPorts } },
    sessionId,
    stepRevision,
    consumed,
    tombstone,
    node: null,
    choices: new Map(),
    view: null,
    busy: opening,
    locked,
  };
}

/** The original NPC method arrives here through its exact actor-owned session provider. */
export function beginWorldActorDialogue(
  runtime,
  actor,
  npc,
  configuration = npc?.自定义数据?.get('对话配置'),
) {
  if (
    !isWorldActor(runtime, actor) ||
    runtime.disposed ||
    disposed.has(runtime) ||
    runtime.state.network?.联机模式 ||
    !isNativeDialogueNpc(runtime, npc) ||
    isWorldDialogueBusy(runtime)
  )
    return false;
  const old = sessions.get(actor);
  if (old) {
    if (!graphCurrent(old)) finish(old);
    else {
      if (old.busy || old.npc !== npc || old.sourceConfiguration !== configuration) return false;
      notify(old, old.view);
      return true;
    }
  }
  const world = runtime.state.world,
    x = npc.x,
    y = npc.y;
  if (
    actor.attributes.允许移动 !== 0 ||
    !(actor.attributes.当前生命值 > 0) ||
    otherAction(runtime, actor) ||
    !counter(x) ||
    !counter(y) ||
    !Number.isSafeInteger(world.当前层数) ||
    x >= world.地牢大小 ||
    y >= world.地牢大小 ||
    world.地牢?.[y]?.[x]?.关联物品 !== npc ||
    !counter(actor.position.x) ||
    !counter(actor.position.y) ||
    Math.abs(actor.position.x - x) + Math.abs(actor.position.y - y) > 1 ||
    npc.唯一标识 == null ||
    runtime.players.list().some((other) => other !== actor && other.inventory.get(npc.唯一标识) === npc) ||
    (getItemOwner(npc) != null && getItemOwner(npc) !== actor) ||
    configuration !== Map.prototype.get.call(npc.自定义数据, '对话配置') ||
    !nativeMap(actor.inventory) ||
    !nativeMap(actor.equipment)
  )
    return false;
  let parsed, snapshot, flags;
  try {
    parsed = cloneHostData(configuration, configLimits);
    snapshot = dataSnapshot(npc.自定义数据);
    flags = flagSnapshot(npc);
  } catch {
    return false;
  }
  const title = npc.名称 || '神秘人';
  if (!configurationValid(runtime, parsed) || !text(title, 1024)) return false;
  const local = getLocalActor(runtime),
    actionPorts = resolveDialogueActionPorts(runtime, actor, local),
    worldPorts = resolveDialogueWorldPorts(runtime, actor, local, dialogueWorldProviderCapabilityNames);
  if (!actionPorts || !worldPorts) return false;
  const sequence = (sequences.get(runtime) ?? 0) + 1;
  if (!Number.isSafeInteger(sequence)) return false;
  sequences.set(runtime, sequence);
  const record = createDialogueRecord(runtime, actor, npc, configuration, parsed, {
    title,
    fingerprint: hostStateKey(snapshot),
    flags,
    actionPorts,
    worldPorts,
    sessionId: 'dialogue:' + sequence,
    stepRevision: 1,
    opening: true,
  });
  sessions.set(actor, record);
  if (!indexes.has(runtime)) indexes.set(runtime, new Set());
  indexes.get(runtime).add(record);
  busy.set(runtime, (busy.get(runtime) ?? 0) + 1);
  let opened = false;
  try {
    check(record);
    if (
      (actor.position.x !== x || actor.position.y !== y) &&
      !createWorldActorMobilityTraversal(runtime, actor, () => check(record)).edge(
        actor.position.x,
        actor.position.y,
        x,
        y,
        false,
        true,
      )
    )
      return false;
    check(record);
    actor.attributes.允许移动++;
    record.locked = true;
    watch(runtime);
    if (!selectStep(record, 'start')) {
      opened = true;
      return true;
    }
    notify(record, record.view);
    check(record);
    opened = true;
    return true;
  } finally {
    record.busy = false;
    busy.set(runtime, Math.max(0, (busy.get(runtime) ?? 1) - 1));
    if (!opened) finish(record);
  }
}

/** Only the synchronously executing, already-consumed step can obtain any effect capability. */
export function requireWorldActorDialogueActionScope(runtime, actor) {
  const scope = actionScopes.get(actor),
    record = sessions.get(actor);
  if (
    !scope ||
    record?.runtime !== runtime ||
    !record.busy ||
    scope.sessionId !== record.sessionId ||
    scope.stepRevision !== record.stepRevision ||
    record.consumed.get(record.stepRevision)?.status !== 'executing'
  )
    throw new TypeError('No live authoritative dialogue action scope');
  check(record);
  return scope;
}
export function recordWorldActorDialogueSelfDestruct(runtime, actor, scope, receipt) {
  const record = sessions.get(actor);
  if (!record || actionScopes.get(actor) !== scope || scope.action?.type !== 'selfDestruct')
    throw new TypeError('Invalid dialogue NPC removal receipt');
  check(record, true);
  if (
    receipt?.npc !== record.npc ||
    receipt.world !== record.world ||
    receipt.dungeon !== record.dungeon ||
    receipt.cell !== record.cell ||
    receipt.x !== record.x ||
    receipt.y !== record.y ||
    typeof receipt.cleared !== 'boolean' ||
    (receipt.cleared ? record.cell.关联物品 !== null : !record.tombstone)
  )
    throw new TypeError('Dialogue NPC removal has no exact cell receipt');
  if (receipt.cleared) record.tombstone = { receipt, occupant: null };
  check(record);
}
export function recordWorldActorDialogueItemPlaced(runtime, actor, scope, receipt) {
  const record = sessions.get(actor);
  if (!record || actionScopes.get(actor) !== scope || scope.action?.type !== 'giveItem')
    throw new TypeError('Invalid dialogue reward placement receipt');
  check(record, true);
  if (
    receipt?.world !== record.world ||
    receipt.dungeon !== record.dungeon ||
    !counter(receipt.x) ||
    !counter(receipt.y) ||
    receipt.cell !== record.dungeon[receipt.y]?.[receipt.x] ||
    receipt.item === record.npc ||
    typeof receipt.placed !== 'boolean' ||
    getItemOwner(receipt.item) != null
  )
    throw new TypeError('Dialogue reward placement has no exact cell receipt');
  if (!receipt.placed) {
    check(record);
    return;
  }
  if (receipt.cell?.关联物品 !== receipt.item) throw new TypeError('Dialogue reward placement changed');
  if (record.tombstone && receipt.cell === record.cell) record.tombstone.occupant = receipt.item;
  check(record);
}
export function recordWorldActorDialogueJarContentPlaced(runtime, actor, scope, receipt) {
  const record = sessions.get(actor);
  if (!record || actionScopes.get(actor) !== scope || scope.action?.type !== 'giveItem')
    throw new TypeError('Invalid dialogue jar content receipt');
  check(record, true);
  if (
    receipt?.world !== record.world ||
    receipt.dungeon !== record.dungeon ||
    !receipt.parentJar ||
    !receipt.content ||
    receipt.parentJar === record.npc ||
    !['item', 'monster'].includes(receipt.kind) ||
    typeof receipt.placed !== 'boolean' ||
    !counter(receipt.x) ||
    !counter(receipt.y) ||
    receipt.cell !== record.dungeon[receipt.y]?.[receipt.x]
  )
    throw new TypeError('Dialogue jar content has no exact source and cell receipt');
  if (!receipt.placed) {
    check(record);
    return;
  }
  const member = receipt.kind === 'item' ? receipt.cell?.关联物品 : receipt.cell?.关联怪物;
  const ownPart =
    receipt.kind === 'monster' &&
    Array.isArray(receipt.content.部位列表) &&
    receipt.content.部位列表.includes(member) &&
    member?.主体 === receipt.content;
  if ((member !== receipt.content && !ownPart) || getItemOwner(receipt.content) != null)
    throw new TypeError('Dialogue jar content placement changed');
  if (record.tombstone && receipt.kind === 'item' && receipt.cell === record.cell)
    record.tombstone.occupant = receipt.content;
  check(record);
}

function selectionValid(record, request) {
  const keys = Reflect.ownKeys(request);
  if (
    keys.some(
      (key) =>
        typeof key !== 'string' || !Object.hasOwn(Object.getOwnPropertyDescriptor(request, key), 'value'),
    )
  )
    return false;
  const extras = Object.hasOwn(request, 'accept')
    ? ['accept']
    : record.view.mode === 'options'
      ? ['choiceId']
      : record.view.mode === 'input'
        ? ['text']
        : [];
  if (
    keys.length !== extras.length + 2 ||
    keys.some((key) => !['sessionId', 'stepRevision', ...extras].includes(key))
  )
    return false;
  if (extras[0] === 'accept') return request.accept === false;
  if (record.view.mode === 'options') return id(request.choiceId) && record.choices.has(request.choiceId);
  return record.view.mode !== 'input' || text(request.text, 4096);
}

export function settleWorldActorDialogue(runtime, actor, request) {
  if (
    !request ||
    typeof request !== 'object' ||
    Array.isArray(request) ||
    !id(request.sessionId) ||
    !counter(request.stepRevision)
  )
    return refused('INVALID');
  const record = sessions.get(actor);
  if (record?.runtime !== runtime || request.sessionId !== record.sessionId) {
    const receipts = closedSessions.get(actor)?.get(request.sessionId);
    return refused(receipts?.has(request.stepRevision) ? 'STEP_SETTLED' : 'SESSION_EXPIRED');
  }
  if (record.busy || isWorldDialogueBusy(runtime)) return refused('BUSY');
  if (!graphCurrent(record)) {
    finish(record);
    return refused('DIALOGUE_EXPIRED');
  }
  if (request.stepRevision !== record.stepRevision)
    return refused(
      record.consumed.has(request.stepRevision)
        ? 'STEP_SETTLED'
        : request.stepRevision < record.stepRevision
          ? 'STEP_EXPIRED'
          : 'STEP_MISMATCH',
    );
  try {
    if (!selectionValid(record, request)) return refused('INVALID_SELECTION');
  } catch {
    return refused('INVALID_SELECTION');
  }
  // Reserve before the very first native write. No callback failure can authorize list replay.
  const receipt = { status: 'executing' };
  record.consumed.set(record.stepRevision, receipt);
  while (record.consumed.size > 64) record.consumed.delete(record.consumed.keys().next().value);
  record.busy = true;
  busy.set(runtime, (busy.get(runtime) ?? 0) + 1);
  const scope = {
    runtime,
    actor,
    npc: record.npc,
    world: record.world,
    dungeon: record.dungeon,
    data: record.runtimeData,
    attributes: record.attributes,
    inventory: record.inventory,
    equipment: record.equipment,
    sessionId: record.sessionId,
    stepRevision: record.stepRevision,
    action: null,
  };
  actionScopes.set(actor, scope);
  const runActions = (actions) => {
    for (const action of actions ?? []) {
      scope.action = action;
      check(record);
      runDialogueActions(record.ports, [action], record.npc);
      check(record);
    }
    scope.action = null;
  };
  try {
    check(record);
    if (request.accept === false || record.view.mode === 'continue') {
      receipt.status = 'settled';
      finish(record);
      return { used: true, closed: true };
    }
    const nextId =
      record.view.mode === 'input'
        ? resolveDialogueSubmission(record.node, request.text.trim(), runActions)
        : applyDialogueOption(record.choices.get(request.choiceId), runActions);
    check(record);
    receipt.status = 'settled';
    if (!Number.isSafeInteger(record.stepRevision + 1)) throw new RangeError('Dialogue step limit exceeded');
    record.stepRevision++;
    const open = selectStep(record, nextId);
    if (open) {
      notify(record, record.view);
      check(record);
    }
    return { used: true, closed: !open };
  } catch (error) {
    receipt.status = 'partial-failure';
    finish(record);
    return refused(typeof error?.code === 'string' ? error.code : 'DIALOGUE_PARTIAL_FAILURE');
  } finally {
    actionScopes.delete(actor);
    scope.action = null;
    record.busy = false;
    busy.set(runtime, Math.max(0, (busy.get(runtime) ?? 1) - 1));
  }
}

const checkpointRequire = (condition, message) => {
  if (!condition) throw new TypeError('Host checkpoint: dialogue ' + message);
};
const checkpointShape = (value, keys) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const checkpointSessionNumber = (value) => {
  if (!id(value) || !/^dialogue:[1-9]\d*$/.test(value)) return null;
  const sequence = Number(value.slice(9));
  return Number.isSafeInteger(sequence) && sequence > 0 ? sequence : null;
};
const checkpointFlagData = (flags) =>
  flags.map(([key, value]) => ({
    key,
    defined: value !== undefined,
    value: value === undefined ? null : value,
  }));
function checkpointFlags(npc, saved) {
  const flags = flagSnapshot(npc);
  checkpointRequire(Array.isArray(saved) && saved.length === flags.length, 'flags are incomplete');
  for (const [index, [key, value]] of flags.entries()) {
    const entry = saved[index];
    checkpointRequire(
      checkpointShape(entry, ['key', 'defined', 'value']) &&
        entry.key === key &&
        typeof entry.defined === 'boolean' &&
        (entry.defined || entry.value === null) &&
        Object.is(value, entry.defined ? entry.value : undefined),
      'flags differ from the restored native source',
    );
  }
  return flags;
}
function checkpointConsumed(map, stepRevision = null) {
  checkpointRequire(nativeMap(map) && map.size <= 64, 'consumed step history is invalid');
  return [...map].map(([revision, receipt]) => {
    checkpointRequire(
      counter(revision) &&
        revision > 0 &&
        receipt &&
        ['settled', 'partial-failure'].includes(receipt.status) &&
        (stepRevision === null || (revision < stepRevision && receipt.status === 'settled')),
      'a consumed step is still executing or inconsistent',
    );
    return { stepRevision: revision, status: receipt.status };
  });
}
function restoreConsumed(entries, stepRevision = null) {
  checkpointRequire(Array.isArray(entries) && entries.length <= 64, 'consumed steps are invalid');
  const result = new Map();
  for (const entry of entries) {
    checkpointRequire(
      checkpointShape(entry, ['stepRevision', 'status']) &&
        counter(entry.stepRevision) &&
        entry.stepRevision > 0 &&
        !result.has(entry.stepRevision) &&
        ['settled', 'partial-failure'].includes(entry.status) &&
        (stepRevision === null || (entry.stepRevision < stepRevision && entry.status === 'settled')),
      'a consumed receipt is invalid',
    );
    result.set(entry.stepRevision, { status: entry.status });
  }
  return result;
}

/** A capture observes legal pending cursors; it does not sweep, cancel or execute a dialogue. */
export function snapshotWorldDialogues(runtime) {
  checkpointRequire(!isWorldDialogueBusy(runtime), 'execution is in progress');
  const records = [...(indexes.get(runtime) ?? [])],
    actors = [...new Set([getLocalActor(runtime), ...runtime.players.list()])],
    sources = new Set(),
    owners = new Set(),
    openSessions = new Map();
  let sequence = sequences.get(runtime) ?? 0;
  checkpointRequire(counter(sequence) && records.length <= 128, 'sequence or capacity is invalid');
  const pending = records.map((record) => {
    const number = checkpointSessionNumber(record.sessionId),
      npcId = String(record.id),
      carried = record.inventory.get(record.id) === record.npc,
      occupant = record.tombstone?.occupant ?? null;
    checkpointRequire(
      record.runtime === runtime &&
        !record.busy &&
        !actionScopes.has(record.actor) &&
        record.locked === true &&
        graphCurrent(record) &&
        number !== null &&
        number <= sequence &&
        counter(record.stepRevision) &&
        record.stepRevision > 0 &&
        !owners.has(record.actorId) &&
        configurationValid(runtime, record.configuration) &&
        record.node &&
        record.node.id !== 'end' &&
        findDialogueNode(record.configuration, record.node.id) === record.node &&
        hostStateKey(record.configuration) ===
          hostStateKey(cloneHostData(record.sourceConfiguration, configLimits)),
      'pending cursor is busy or inconsistent',
    );
    const projection = { ...record };
    installStep(projection, record.node);
    checkpointRequire(
      hostStateKey(projection.view) === hostStateKey(record.view) &&
        nativeMap(record.choices) &&
        record.choices.size === projection.choices.size &&
        [...projection.choices].every(([choiceId, option]) => record.choices.get(choiceId) === option),
      'selected node and choices disagree',
    );
    if (occupant !== null) {
      checkpointRequire(
        occupant instanceof runtime.types.物品 && occupant !== record.npc && occupant.唯一标识 != null,
        'tombstone occupant has no native item identity',
      );
      sources.add(occupant);
    }
    sources.add(record.npc);
    owners.add(record.actorId);
    openSessions.set(record.actorId, record.sessionId);
    return {
      actorId: record.actorId,
      npcId,
      sessionId: record.sessionId,
      stepRevision: record.stepRevision,
      title: record.title,
      origin: { ...record.origin },
      locked: true,
      source: {
        kind: record.tombstone ? 'tombstone' : carried ? 'carried' : 'ground',
        floor: record.floor,
        x: record.x,
        y: record.y,
        ownerId: record.owner?.id ?? null,
        carried,
      },
      flags: checkpointFlagData(record.flags),
      dataKey: record.dataKey,
      sourceConfiguration: { npcId, key: '对话配置' },
      configuration: record.configuration,
      nodeId: record.node.id,
      consumed: checkpointConsumed(record.consumed, record.stepRevision),
      tombstone: record.tombstone
        ? { occupantId: occupant === null ? null : String(occupant.唯一标识) }
        : null,
    };
  });
  const history = [];
  for (const actor of actors) {
    const receipts = closedSessions.get(actor);
    if (!receipts?.size) continue;
    checkpointRequire(
      nativeMap(receipts) && receipts.size <= 16 && isWorldActor(runtime, actor),
      'closed history has no native actor',
    );
    const entries = [];
    for (const [sessionId, consumed] of receipts) {
      const number = checkpointSessionNumber(sessionId);
      checkpointRequire(
        number !== null && openSessions.get(actor.id) !== sessionId,
        'closed session identity is inconsistent',
      );
      sequence = Math.max(sequence, number);
      entries.push({ sessionId, consumed: checkpointConsumed(consumed) });
    }
    history.push({ actorId: actor.id, records: entries });
  }
  return {
    data: cloneHostData({ sequence, records: pending, closed: history }, checkpointLimits),
    sources: Object.freeze([...sources]),
  };
}

/** Fresh-host adoption after all native items, source aliases and actor providers are bound. */
export function restoreWorldDialogues(runtime, host, saved, { items, actors } = {}) {
  const data = cloneHostData(saved, checkpointLimits);
  checkpointRequire(
    !runtime.disposed &&
      !disposed.has(runtime) &&
      runtime.nativeHost === host &&
      host &&
      !host.closed &&
      !runtime.state.network?.联机模式 &&
      !restoredHosts.has(host) &&
      !isWorldDialogueBusy(runtime) &&
      !indexes.get(runtime)?.size &&
      (sequences.get(runtime) ?? 0) === 0 &&
      nativeMap(items) &&
      nativeMap(actors),
    'restore requires a fresh registered native host',
  );
  checkpointRequire(
    checkpointShape(data, ['sequence', 'records', 'closed']) &&
      counter(data.sequence) &&
      Array.isArray(data.records) &&
      data.records.length <= 128 &&
      Array.isArray(data.closed) &&
      data.closed.length <= actors.size,
    'data is invalid',
  );
  const histories = new Map(),
    owners = new Set(),
    world = runtime.state.world;
  for (const entry of data.closed) {
    checkpointRequire(
      checkpointShape(entry, ['actorId', 'records']) &&
        id(entry.actorId) &&
        Array.isArray(entry.records) &&
        entry.records.length > 0 &&
        entry.records.length <= 16 &&
        !histories.has(entry.actorId),
      'closed actor history is invalid',
    );
    const actor = actors.get(entry.actorId),
      history = new Map();
    checkpointRequire(
      isWorldActor(runtime, actor) && !closedSessions.get(actor)?.size && !sessions.has(actor),
      'closed actor is not fresh',
    );
    for (const receipt of entry.records) {
      const number = checkpointSessionNumber(receipt.sessionId);
      checkpointRequire(
        checkpointShape(receipt, ['sessionId', 'consumed']) &&
          number !== null &&
          number <= data.sequence &&
          !history.has(receipt.sessionId),
        'closed receipt is invalid',
      );
      history.set(receipt.sessionId, restoreConsumed(receipt.consumed));
    }
    histories.set(entry.actorId, { actor, history });
  }
  const planned = data.records.map((entry) => {
    const number = checkpointSessionNumber(entry.sessionId),
      actor = actors.get(entry.actorId),
      npc = items.get(entry.npcId),
      source = entry.source,
      sourceConfiguration = npc
        ? Map.prototype.get.call(Object.getOwnPropertyDescriptor(npc, '自定义数据')?.value, '对话配置')
        : null;
    checkpointRequire(
      checkpointShape(entry, [
        'actorId',
        'npcId',
        'sessionId',
        'stepRevision',
        'title',
        'origin',
        'locked',
        'source',
        'flags',
        'dataKey',
        'sourceConfiguration',
        'configuration',
        'nodeId',
        'consumed',
        'tombstone',
      ]) &&
        id(entry.actorId) &&
        typeof entry.npcId === 'string' &&
        isWorldActor(runtime, actor) &&
        !owners.has(entry.actorId) &&
        !sessions.has(actor) &&
        !hasWorldActorFeeNpc(runtime, actor) &&
        !closedSessions.get(actor)?.size &&
        !histories.get(entry.actorId)?.history.has(entry.sessionId) &&
        number !== null &&
        number <= data.sequence &&
        counter(entry.stepRevision) &&
        entry.stepRevision > 0 &&
        isNativeDialogueNpc(runtime, npc) &&
        typeof npc.尝试互动 === 'function' &&
        typeof npc.使用 === 'function' &&
        String(npc.唯一标识) === entry.npcId &&
        text(entry.title, 1024) &&
        (npc.名称 || '神秘人') === entry.title &&
        entry.locked === true &&
        checkpointShape(entry.origin, ['x', 'y']) &&
        counter(entry.origin.x) &&
        counter(entry.origin.y) &&
        actor.position.x === entry.origin.x &&
        actor.position.y === entry.origin.y &&
        counter(actor.attributes.允许移动) &&
        actor.attributes.允许移动 > 0 &&
        checkpointShape(source, ['kind', 'floor', 'x', 'y', 'ownerId', 'carried']) &&
        ['ground', 'carried', 'tombstone'].includes(source.kind) &&
        source.floor === world.当前层数 &&
        counter(source.x) &&
        counter(source.y) &&
        source.x < world.地牢大小 &&
        source.y < world.地牢大小 &&
        npc.x === source.x &&
        npc.y === source.y &&
        typeof source.carried === 'boolean' &&
        source.carried === (actor.inventory.get(npc.唯一标识) === npc) &&
        (getItemOwner(npc) == null || getItemOwner(npc) === actor) &&
        source.ownerId === (getItemOwner(npc)?.id ?? null) &&
        Math.abs(entry.origin.x - source.x) + Math.abs(entry.origin.y - source.y) <= 1 &&
        typeof entry.dataKey === 'string' &&
        hostStateKey(dataSnapshot(npc.自定义数据)) === entry.dataKey &&
        checkpointShape(entry.sourceConfiguration, ['npcId', 'key']) &&
        entry.sourceConfiguration.npcId === entry.npcId &&
        entry.sourceConfiguration.key === '对话配置' &&
        configurationValid(runtime, entry.configuration) &&
        hostStateKey(entry.configuration) ===
          hostStateKey(cloneHostData(sourceConfiguration, configLimits)) &&
        id(entry.nodeId) &&
        entry.nodeId !== 'end',
      'restored cursor does not match its original native graph',
    );
    let tombstone = null;
    if (entry.tombstone !== null) {
      checkpointRequire(
        checkpointShape(entry.tombstone, ['occupantId']) &&
          source.kind === 'tombstone' &&
          (entry.tombstone.occupantId === null ||
            (typeof entry.tombstone.occupantId === 'string' && entry.tombstone.occupantId !== entry.npcId)),
        'tombstone identity is invalid',
      );
      const occupant = entry.tombstone.occupantId === null ? null : items.get(entry.tombstone.occupantId),
        cell = world.地牢[source.y]?.[source.x];
      checkpointRequire(
        (entry.tombstone.occupantId === null ||
          (occupant instanceof runtime.types.物品 &&
            String(occupant.唯一标识) === entry.tombstone.occupantId)) &&
          cell &&
          (cell.关联物品 === null || cell.关联物品 === occupant),
        'tombstone cell or retained occupant is inconsistent',
      );
      tombstone = { occupant };
    } else {
      checkpointRequire(
        source.kind === (source.carried ? 'carried' : 'ground') &&
          world.地牢[source.y]?.[source.x]?.关联物品 === npc,
        'ground/carried NPC has no exact original cell',
      );
    }
    const parsed = cloneHostData(entry.configuration, configLimits),
      node = findDialogueNode(parsed, entry.nodeId),
      local = getLocalActor(runtime),
      actionPorts = resolveDialogueActionPorts(runtime, actor, local),
      worldPorts = resolveDialogueWorldPorts(runtime, actor, local, dialogueWorldProviderCapabilityNames);
    checkpointRequire(node && actionPorts && worldPorts, 'selected node or native providers are missing');
    owners.add(entry.actorId);
    const record = createDialogueRecord(runtime, actor, npc, sourceConfiguration, parsed, {
      title: entry.title,
      fingerprint: entry.dataKey,
      flags: checkpointFlags(npc, entry.flags),
      actionPorts,
      worldPorts,
      sessionId: entry.sessionId,
      stepRevision: entry.stepRevision,
      consumed: restoreConsumed(entry.consumed, entry.stepRevision),
      tombstone,
      locked: true,
      origin: { ...entry.origin },
    });
    installStep(record, node);
    return record;
  });
  const installed = [],
    previousIndex = indexes.get(runtime),
    index = previousIndex ?? new Set();
  try {
    if (planned.length) indexes.set(runtime, index);
    for (const record of planned) {
      sessions.set(record.actor, record);
      index.add(record);
      installed.push(record);
    }
    for (const record of planned) check(record);
    if (planned.length) watch(runtime);
  } catch (error) {
    // Never use finish() for a failed birth: it emits closure and spends the restored lock.
    for (const record of installed) {
      if (sessions.get(record.actor) === record) sessions.delete(record.actor);
      index.delete(record);
    }
    if (!previousIndex && !index.size) indexes.delete(runtime);
    throw error;
  }
  for (const { actor, history } of histories.values()) closedSessions.set(actor, history);
  sequences.set(runtime, data.sequence);
  restoredHosts.add(host);
  return planned.length;
}
