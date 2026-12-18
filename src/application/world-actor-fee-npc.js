import { getItemOwner } from '../features/items/ownership.js';
import { cloneHostData, hostStateKey } from '../features/network/host-state-data.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getLocalActor } from './actor-directory.js';
import { createWorldActorMobilityTraversal } from './world-actor-mobility-traversal.js';
import { hasWorldActorDialogue, isWorldDialogueBusy } from './world-actor-dialogue.js';
import { hasWorldActorTrade, isWorldTradeBusy } from './world-party-trade.js';
import { isWorldTeamFloorBusy, hasWorldTeamFloorReward } from './world-team-floor-transition.js';
import { hasWorldUpgrade, hasWorldUpgradePhase } from './world-actor-upgrade.js';
import { hasWorldActorShop } from './world-actor-shop.js';
import { hasWorldActorFusion } from './world-actor-fusion.js';
import { hasWorldActorRepair } from './world-actor-repair.js';
import { hasWorldActorWish } from './world-actor-wishing-well.js';
import { hasWorldActorAltar, isWorldAltarBusy } from './world-actor-altars.js';
import { hasWorldActorShrine, isWorldShrineBusy } from './world-actor-shrine.js';
import { hasWorldActorCleansing, isWorldCleansingBusy } from './world-actor-cleansing-stone.js';
import { hasActorObstaclePlacement, isWorldObstacleBusy } from './world-actor-obstacles.js';
import { isWorldSpringWaterBusy } from './world-actor-spring-water.js';
import { isWorldSwitchBusy } from './world-actor-switches.js';
import { isWorldTimerBusy } from './world-timer-context.js';
import { isWorldBombBusy } from './world-actor-bombs.js';
import { isWorldConsumableBusy } from './world-actor-consumables.js';
import { isWorldSeedBusy } from './world-actor-seeds.js';
import { runGamblerInteraction, createGamblerSettlement } from '../features/npc/gambler.js';
import { runMercenaryInteraction, createMercenarySettlement } from '../features/npc/mercenary.js';
import { createWorldActorFeeNpcPorts } from './world-actor-fee-npc-actions.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { canCreateWorldActorMercenary } from './world-actor-mercenaries.js';
import { PAID_GAMBLER_PRIZE_KEY, pendingGamblerPrizeStatus } from './gambler-prize-delivery.js';

// A quote contains capabilities, not data for a save or for an opponent's public map.
const authorities = new WeakMap(),
  sessions = new WeakMap(),
  closed = new WeakMap(),
  sequences = new WeakMap();
const executing = new WeakMap(),
  watched = new WeakSet(),
  disposed = new WeakSet(),
  restoredHosts = new WeakSet();
const limits = Object.freeze({ maxNodes: 4096, maxDepth: 16, maxBytes: 65536 });
const checkpointLimits = Object.freeze({ maxNodes: 4000000, maxDepth: 64, maxBytes: 64 * 1024 * 1024 });
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const identifier = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const own = (object, key) => {
  const field = object && Object.getOwnPropertyDescriptor(object, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const mapMethods = Object.freeze(
  Object.fromEntries(
    ['get', 'set', 'has', 'entries', 'values', 'delete'].map((key) => [key, own(Map.prototype, key)]),
  ),
);
const mapSize = Object.getOwnPropertyDescriptor(Map.prototype, 'size').get;
function methodValue(object, key, prototype) {
  const field = Object.getOwnPropertyDescriptor(object, key);
  return field ? (Object.hasOwn(field, 'value') ? field.value : undefined) : own(prototype, key);
}
const nativeMap = (map) => {
  try {
    if (
      !map ||
      Object.getPrototypeOf(map) !== Map.prototype ||
      Object.hasOwn(map, 'size') ||
      Object.getOwnPropertyDescriptor(Map.prototype, 'size')?.get !== mapSize ||
      !Object.entries(mapMethods).every(
        ([key, method]) =>
          own(Map.prototype, key) === method && methodValue(map, key, Map.prototype) === method,
      )
    )
      return false;
    Reflect.apply(mapMethods.has, map, [mapMethods]); // Native brand check, without any map getter.
    return true;
  } catch {
    return false;
  }
};
const dataKey = (data) => {
  if (!nativeMap(data) || Reflect.apply(mapSize, data, []) > 512)
    throw new TypeError('Invalid native fee NPC data');
  return hostStateKey(cloneHostData([...Map.prototype.entries.call(data)], limits));
};
const feeKey = (kind) => (kind === 'gambler' ? '抽奖费用' : '雇佣费用');
const refused = (code) => ({ used: false, code });
function flagSnapshot(npc) {
  return ['名称', '类型', '强化', '能否拾起', '是否正常物品', '是否隐藏', '阻碍怪物'].map((key) => {
    const field = Object.getOwnPropertyDescriptor(npc, key);
    if (field && !Object.hasOwn(field, 'value'))
      throw new TypeError('Fee NPC flags must be native data, not getters');
    return [key, field?.value];
  });
}

export function nativeFeeNpcKind(runtime, npc) {
  try {
    const binding = authorities.get(runtime);
    if (
      !binding ||
      runtime.types !== binding.types ||
      own(runtime.types, '物品') !== binding.Item ||
      !nativeMap(own(npc, '自定义数据'))
    )
      return null;
    for (const entry of binding.npcs) {
      const { kind, name, Type, prototype, interact, use } = entry;
      if (
        own(runtime.types, name) === Type &&
        own(Type, 'prototype') === prototype &&
        Object.getPrototypeOf(npc) === prototype &&
        own(prototype, '尝试互动') === interact &&
        own(prototype, '使用') === use &&
        methodValue(npc, '尝试互动', prototype) === interact &&
        methodValue(npc, '使用', prototype) === use
      )
        return kind;
    }
  } catch {
    /* No getter or partial native registry can supply a fee capability. */
  }
  return null;
}

function authorityCurrent(binding) {
  return (
    binding?.active === true &&
    !disposed.has(binding.runtime) &&
    !binding.runtime.disposed &&
    binding.runtime.nativeHost === binding.host &&
    !binding.host.closed &&
    !binding.runtime.state.network?.联机模式
  );
}
function taskCurrent(binding, actor) {
  return (
    !!actor &&
    authorityCurrent(binding) &&
    binding.depth > 0 &&
    binding.ready(actor.id) === true &&
    isWorldActor(binding.runtime, actor)
  );
}

export function registerWorldFeeNpcHost(runtime, host, { ready }) {
  if (authorities.has(runtime) || typeof ready !== 'function')
    throw new TypeError('Fee NPC authority already exists or has no ready port');
  const types = runtime.types,
    Item = own(types, '物品'),
    itemPrototype = own(Item, 'prototype'),
    npcs = [];
  for (const [kind, name] of [
    ['gambler', '赌徒'],
    ['mercenary', '佣兵契约'],
  ]) {
    const Type = own(types, name),
      prototype = own(Type, 'prototype');
    const interact = own(prototype, '尝试互动'),
      use = own(prototype, '使用');
    if (
      typeof Item === 'function' &&
      itemPrototype &&
      typeof Type === 'function' &&
      prototype &&
      Object.prototype.isPrototypeOf.call(itemPrototype, prototype) &&
      typeof interact === 'function' &&
      typeof use === 'function'
    )
      npcs.push(Object.freeze({ kind, name, Type, prototype, interact, use }));
  }
  const binding = {
    runtime,
    host,
    ready,
    types,
    Item,
    npcs: Object.freeze(npcs),
    active: true,
    depth: 0,
    sequence: sequences.get(runtime) ?? 0,
    records: new Set(),
  };
  authorities.set(runtime, binding);
  return binding;
}
/** Like other native submit scopes, this closes before an await can admit another task. */
export function runWorldFeeNpcHostTask(runtime, host, task) {
  const binding = authorities.get(runtime);
  if (!authorityCurrent(binding) || binding.host !== host) return task();
  binding.depth++;
  try {
    return task();
  } finally {
    binding.depth--;
  }
}
export function cancelWorldFeeNpcHost(runtime, host) {
  const binding = authorities.get(runtime);
  if (!binding || binding.host !== host) return false;
  binding.active = false;
  for (const record of [...binding.records]) finish(record);
  authorities.delete(runtime);
  return true;
}

export function isWorldFeeNpcBusy(runtime) {
  return (executing.get(runtime) ?? 0) > 0;
}
export function hasWorldFeeNpcs(runtime) {
  return (authorities.get(runtime)?.records.size ?? 0) > 0;
}
export function hasWorldActorFeeNpc(runtime, actor) {
  return sessions.get(actor)?.runtime === runtime;
}

function graphCurrent(record, ignoreCell = false) {
  const { runtime, actor, npc, world, binding } = record;
  try {
    return (
      sessions.get(actor) === record &&
      authorityCurrent(binding) &&
      authorities.get(runtime) === binding &&
      isWorldActor(runtime, actor) &&
      runtime.players === record.directory &&
      runtime.state === record.state &&
      runtime.state.game === record.game &&
      runtime.state.world === world &&
      runtime.data === record.runtimeData &&
      runtime.types === record.types &&
      world.地牢 === record.dungeon &&
      world.地牢大小 === record.size &&
      world.当前层数 === record.floor &&
      getWorldFloorEpoch(runtime) === record.floorEpoch &&
      record.dungeon[record.y] === record.row &&
      record.row[record.x] === record.cell &&
      (ignoreCell ||
        record.cell.关联物品 === npc ||
        (record.busy && record.occupants.has(record.cell.关联物品))) &&
      nativeFeeNpcKind(runtime, npc) === record.kind &&
      own(runtime.types, record.typeName) === record.Type &&
      Object.getPrototypeOf(npc) === record.prototype &&
      npc.尝试互动 === record.interact &&
      npc.使用 === record.use &&
      own(npc, '唯一标识') === record.id &&
      own(npc, '自定义数据') === record.data &&
      own(npc, 'x') === record.x &&
      own(npc, 'y') === record.y &&
      getItemOwner(npc) === record.owner &&
      record.flags.every(([key, value]) => Object.is(own(npc, key), value)) &&
      dataKey(record.data) === record.dataKey &&
      Map.prototype.get.call(record.data, feeKey(record.kind)) === record.expectedFee &&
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
      actor.summons === record.summons &&
      actor.visitedRooms === record.visitedRooms &&
      world.房间地图 === record.roomMap &&
      Array.isArray(record.summons) &&
      actor.activePets === record.pets &&
      actor.attributes.当前生命值 > 0 &&
      counter(actor.attributes.允许移动) &&
      (!record.locked || actor.attributes.允许移动 > 0) &&
      itemDomainsFor(runtime, actor) === record.domains &&
      record.game.prng === record.random &&
      runtime.rules.catalog.获取所有可用的定义 === record.catalog &&
      runtime.rules.placement.放置物品到单元格 === record.placeItem &&
      runtime.rules.placement.放置怪物到单元格 === record.placeMonster &&
      runtime.rules.generation.寻找可放置位置 === record.findPlacement &&
      own(runtime.types, '金币') === record.Gold &&
      own(runtime.types, '炸弹') === record.Bomb &&
      own(runtime.types, '佣兵单位') === record.Mercenary
    );
  } catch {
    return false;
  }
}
function check(record, ignoreCell = false) {
  if (!graphCurrent(record, ignoreCell))
    throw Object.assign(new TypeError('Fee NPC quote owner expired'), { code: 'QUOTE_EXPIRED' });
  if (record.receipt && !taskCurrent(record.binding, record.actor))
    throw Object.assign(new TypeError('Fee NPC effect is outside its host task'), { code: 'NO_AUTHORITY' });
}
function effect(record, ignoreCell = false) {
  check(record, ignoreCell);
  if (!record.busy || !record.receipt || record.receipt.status !== 'executing')
    throw new TypeError('Fee NPC effect requires an already consumed quote');
}
function notify(record, data) {
  try {
    record.runtime.events?.emit?.('actor:interaction', { id: record.actor.id, data });
  } catch (error) {
    record.runtime.platform?.console?.warn?.('Fee NPC presentation failed', error);
  }
}
function release(record) {
  if (!record.locked) return;
  record.locked = false;
  const field = Object.getOwnPropertyDescriptor(record.attributes, '允许移动');
  if (field && Object.hasOwn(field, 'value') && field.writable && counter(field.value) && field.value > 0)
    record.attributes.允许移动 = field.value - 1;
}
function finish(record) {
  if (sessions.get(record.actor) !== record) return;
  sessions.delete(record.actor);
  record.binding.records.delete(record);
  record.callback = null;
  release(record);
  const receipts = closed.get(record.actor) ?? new Map();
  receipts.set(record.sessionId, { stepRevision: record.stepRevision, consumed: Boolean(record.receipt) });
  while (receipts.size > 16) receipts.delete(receipts.keys().next().value);
  closed.set(record.actor, receipts);
  notify(record, {
    type: 'feeNpc',
    sessionId: record.sessionId,
    stepRevision: record.stepRevision,
    closed: true,
  });
}
export function cancelWorldActorFeeNpc(runtime, actor, retire = false) {
  const record = sessions.get(actor);
  if (record?.runtime === runtime && !record.busy) finish(record);
  if (retire) closed.delete(actor);
}
export function sweepWorldActorFeeNpc(runtime, actor) {
  const record = sessions.get(actor);
  if (record?.runtime === runtime && !record.busy && !graphCurrent(record)) finish(record);
}
export function sweepWorldFeeNpcs(runtime) {
  for (const record of authorities.get(runtime)?.records ?? []) sweepWorldActorFeeNpc(runtime, record.actor);
}
export function currentFeeNpcSource(runtime, actor) {
  const record = sessions.get(actor);
  return record?.runtime === runtime && !record.busy && graphCurrent(record) ? record.npc : null;
}
export function peekWorldActorFeeNpcInteraction(runtime, actor) {
  const record = sessions.get(actor);
  return record?.runtime === runtime && !record.busy && graphCurrent(record) ? record.view : null;
}
function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = runtime.players.onRemove((actor) => cancelWorldActorFeeNpc(runtime, actor, true));
  const down = runtime.events?.on?.('actor:down', ({ id }) => {
    if (runtime.players.has(id)) cancelWorldActorFeeNpc(runtime, runtime.players.require(id));
  });
  const floor = runtime.events?.on?.('team:arrived', () => {
    for (const record of [...(authorities.get(runtime)?.records ?? [])]) if (!record.busy) finish(record);
  });
  runtime.onDispose?.(() => {
    disposed.add(runtime);
    const binding = authorities.get(runtime);
    if (binding) cancelWorldFeeNpcHost(runtime, binding.host);
    off();
    down?.();
    floor?.();
    watched.delete(runtime);
  });
}
function otherAction(runtime, actor) {
  return (
    isWorldDialogueBusy(runtime) ||
    isWorldTradeBusy(runtime) ||
    isWorldTeamFloorBusy(runtime) ||
    hasWorldTeamFloorReward(runtime) ||
    hasWorldUpgradePhase(runtime) ||
    hasWorldActorDialogue(runtime, actor) ||
    hasWorldActorTrade(runtime, actor) ||
    hasWorldUpgrade(runtime, actor) ||
    hasWorldActorShop(runtime, actor) ||
    hasWorldActorFusion(runtime, actor) ||
    hasWorldActorRepair(runtime, actor) ||
    hasWorldActorWish(runtime, actor) ||
    hasWorldActorAltar(runtime, actor) ||
    hasWorldActorShrine(runtime, actor) ||
    hasWorldActorCleansing(runtime, actor) ||
    hasActorObstaclePlacement(runtime, actor) ||
    isWorldSwitchBusy(runtime) ||
    isWorldTimerBusy(runtime) ||
    isWorldObstacleBusy(runtime) ||
    isWorldBombBusy(runtime) ||
    isWorldConsumableBusy(runtime) ||
    isWorldSeedBusy(runtime) ||
    isWorldAltarBusy(runtime) ||
    isWorldShrineBusy(runtime) ||
    isWorldCleansingBusy(runtime) ||
    isWorldSpringWaterBusy(runtime) ||
    actor.isGrappling ||
    actor.isTeleporting ||
    actor.isPlacingObstacle ||
    actor.itemTargetHandler ||
    actor.playerAnimation?.正在动画
  );
}

/** Pin a fresh native graph without opening consent, moving, locking or running any effect. */
function createFeeNpcRecord(
  runtime,
  binding,
  actor,
  npc,
  kind,
  {
    fee,
    expectedFee = fee,
    title,
    flags,
    fingerprint,
    sessionId,
    stepRevision,
    opening = false,
    locked = false,
    origin = { x: actor.position.x, y: actor.position.y },
  },
) {
  const world = runtime.state.world,
    x = own(npc, 'x'),
    y = own(npc, 'y'),
    typeName = kind === 'gambler' ? '赌徒' : '佣兵契约';
  const record = {
    runtime,
    binding,
    actor,
    npc,
    kind,
    Type: own(runtime.types, typeName),
    Gold: own(runtime.types, '金币'),
    Bomb: own(runtime.types, '炸弹'),
    Mercenary: own(runtime.types, '佣兵单位'),
    typeName,
    world,
    state: runtime.state,
    game: runtime.state.game,
    directory: runtime.players,
    runtimeData: runtime.data,
    types: runtime.types,
    dungeon: world.地牢,
    size: world.地牢大小,
    floor: world.当前层数,
    floorEpoch: getWorldFloorEpoch(runtime),
    row: world.地牢[y],
    cell: world.地牢[y][x],
    x,
    y,
    prototype: Object.getPrototypeOf(npc),
    interact: npc.尝试互动,
    use: npc.使用,
    id: own(npc, '唯一标识'),
    data: own(npc, '自定义数据'),
    owner: getItemOwner(npc),
    dataKey: fingerprint,
    expectedFee,
    fee,
    title,
    flags,
    actorId: actor.id,
    position: actor.position,
    origin,
    inventory: actor.inventory,
    equipment: actor.equipment,
    attributes: actor.attributes,
    initial: actor.initialAttributes,
    permanent: actor.permanentBuffs,
    summons: actor.summons,
    pets: actor.activePets,
    domains: itemDomainsFor(runtime, actor),
    visitedRooms: actor.visitedRooms,
    roomMap: world.房间地图,
    random: runtime.state.game.prng,
    catalog: runtime.rules.catalog.获取所有可用的定义,
    placeItem: runtime.rules.placement.放置物品到单元格,
    placeMonster: runtime.rules.placement.放置怪物到单元格,
    findPlacement: runtime.rules.generation.寻找可放置位置,
    sessionId,
    stepRevision,
    callback: null,
    view: null,
    receipt: null,
    occupants: new Set(),
    busy: opening,
    opening,
    locked,
    ports: null,
  };
  record.check = () => check(record);
  record.effect = () => effect(record);
  record.updateFee = (value) => {
    effect(record);
    if (!Number.isSafeInteger(value) || value <= 0)
      throw new RangeError('Fee NPC price exceeds safe integer range');
    Map.prototype.set.call(record.data, feeKey(record.kind), value);
    record.expectedFee = value;
    record.dataKey = dataKey(record.data);
    check(record);
  };
  const samePrize = (expected) => {
    const actual = Map.prototype.get.call(record.data, PAID_GAMBLER_PRIZE_KEY);
    return expected === null
      ? actual === undefined
      : hostStateKey(cloneHostData(actual, limits)) === hostStateKey(expected);
  };
  record.retainPrize = (expected, value) => {
    effect(record);
    if (record.kind !== 'gambler' || !samePrize(expected))
      throw new TypeError('Paid prize source changed before retention');
    Map.prototype.set.call(record.data, PAID_GAMBLER_PRIZE_KEY, value);
    record.dataKey = dataKey(record.data);
    check(record);
  };
  record.commitPrize = (expected, value) => {
    effect(record);
    if (
      record.kind !== 'gambler' ||
      !samePrize(expected) ||
      !Number.isSafeInteger(value) ||
      value !== record.expectedFee + 25
    )
      throw new TypeError('Paid prize delivery changed before its one price increase');
    Map.prototype.delete.call(record.data, PAID_GAMBLER_PRIZE_KEY);
    Map.prototype.set.call(record.data, '抽奖费用', value);
    record.expectedFee = value;
    record.dataKey = dataKey(record.data);
    check(record);
  };
  record.allowPlacement = (scope, receipt) => {
    effect(record, true);
    if (
      scope.actor !== actor ||
      scope.sessionId !== record.sessionId ||
      scope.dungeon !== record.dungeon ||
      receipt.world !== record.world ||
      receipt.dungeon !== record.dungeon
    )
      throw new TypeError('Fee NPC placement belongs to another consumed quote');
    const occupant = receipt.item ?? receipt.content;
    if (receipt.placed && receipt.cell === record.cell && record.cell.关联物品 === occupant)
      record.occupants.add(occupant);
    check(record);
  };
  return record;
}

/** The native NPC methods arrive through the actor's exact registered trading provider. */
export function beginWorldActorFeeNpc(runtime, actor, npc) {
  const binding = authorities.get(runtime),
    kind = nativeFeeNpcKind(runtime, npc);
  if (!kind || !taskCurrent(binding, actor) || isWorldDialogueBusy(runtime)) return false;
  const previous = sessions.get(actor);
  if (previous) {
    if (!graphCurrent(previous)) finish(previous);
    else {
      if (previous.npc !== npc || previous.busy) return false;
      notify(previous, previous.view);
      return true;
    }
  }
  const world = runtime.state.world,
    x = own(npc, 'x'),
    y = own(npc, 'y'),
    data = own(npc, '自定义数据');
  const amount = Map.prototype.get.call(data, feeKey(kind));
  const title = own(npc, '名称');
  if (
    binding.records.size >= 128 ||
    otherAction(runtime, actor) ||
    actor.attributes.允许移动 !== 0 ||
    (kind === 'mercenary' && !canCreateWorldActorMercenary(runtime, actor)) ||
    !(actor.attributes.当前生命值 > 0) ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    typeof title !== 'string' ||
    title.length > 1024 ||
    !counter(x) ||
    !counter(y) ||
    !counter(actor.position.x) ||
    !counter(actor.position.y) ||
    Math.abs(actor.position.x - x) + Math.abs(actor.position.y - y) > 1 ||
    !Number.isSafeInteger(world.当前层数) ||
    !Number.isSafeInteger(world.地牢大小) ||
    world.地牢大小 < 1 ||
    world.地牢大小 > 512 ||
    x >= world.地牢大小 ||
    y >= world.地牢大小 ||
    world.地牢?.[y]?.[x]?.关联物品 !== npc ||
    own(npc, '唯一标识') == null ||
    getItemOwner(npc) != null ||
    !nativeMap(actor.inventory) ||
    !nativeMap(actor.equipment) ||
    !Array.isArray(actor.summons) ||
    !Array.isArray(actor.activePets) ||
    !itemDomainsFor(runtime, actor)?.inventory
  )
    return false;
  const Gold = own(runtime.types, '金币'),
    Bomb = own(runtime.types, '炸弹'),
    Mercenary = own(runtime.types, '佣兵单位');
  if ([Gold, Bomb, Mercenary].some((type) => typeof type !== 'function')) return false;
  let fingerprint, flags;
  try {
    fingerprint = dataKey(data);
    flags = flagSnapshot(npc);
  } catch {
    return false;
  }
  if (typeof own(npc, '强化') !== 'boolean') return false;
  const sequence = binding.sequence + 1;
  if (!Number.isSafeInteger(sequence)) return false;
  binding.sequence = sequence;
  sequences.set(runtime, sequence);
  const record = createFeeNpcRecord(runtime, binding, actor, npc, kind, {
    fee: amount,
    title,
    flags,
    fingerprint,
    sessionId: 'feeNpc:' + sequence,
    stepRevision: 1,
    opening: true,
  });
  sessions.set(actor, record);
  binding.records.add(record);
  executing.set(runtime, (executing.get(runtime) ?? 0) + 1);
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
    record.ports = createWorldActorFeeNpcPorts(record);
    const run = kind === 'gambler' ? runGamblerInteraction : runMercenaryInteraction;
    if (run(actor, npc, record.ports) !== true) return false;
    check(record);
    if (typeof record.callback !== 'function' || !record.view)
      throw new TypeError('Native fee NPC did not create one quote');
    watch(runtime);
    notify(record, record.view);
    check(record);
    opened = true;
    return true;
  } catch (error) {
    runtime.platform?.console?.warn?.('Native fee NPC quote refused', error);
    return false;
  } finally {
    record.opening = false;
    record.busy = false;
    executing.set(runtime, Math.max(0, (executing.get(runtime) ?? 1) - 1));
    if (!opened) finish(record);
  }
}

function validSelection(record, request) {
  if (request === null || typeof request !== 'object' || Array.isArray(request)) return false;
  const keys = Reflect.ownKeys(request);
  if (
    !keys.every(
      (key) =>
        typeof key === 'string' && Object.hasOwn(Object.getOwnPropertyDescriptor(request, key), 'value'),
    )
  )
    return false;
  return (
    keys.length === 3 &&
    keys.includes('sessionId') &&
    keys.includes('stepRevision') &&
    ((keys.includes('accept') && request.accept === false) ||
      (keys.includes('choiceId') && request.choiceId === 'accept')) &&
    request.sessionId === record.sessionId &&
    request.stepRevision === record.stepRevision
  );
}
/** Consume before payment, RNG, construction, placement or notifications. Never replay a partial callback. */
export function settleWorldActorFeeNpc(runtime, actor, request) {
  const sessionId = own(request, 'sessionId'),
    stepRevision = own(request, 'stepRevision');
  if (
    !request ||
    typeof request !== 'object' ||
    Array.isArray(request) ||
    !identifier(sessionId) ||
    !counter(stepRevision)
  )
    return refused('INVALID');
  const record = sessions.get(actor);
  if (record?.runtime !== runtime || record.sessionId !== sessionId) {
    const old = closed.get(actor)?.get(sessionId);
    return refused(old?.consumed && old.stepRevision === stepRevision ? 'STEP_SETTLED' : 'SESSION_EXPIRED');
  }
  if (record.busy || isWorldDialogueBusy(runtime)) return refused('BUSY');
  if (!taskCurrent(record.binding, actor)) return refused('NO_AUTHORITY');
  if (!graphCurrent(record)) {
    finish(record);
    return refused('QUOTE_EXPIRED');
  }
  if (stepRevision !== record.stepRevision) return refused('STEP_MISMATCH');
  try {
    if (!validSelection(record, request)) return refused('INVALID_SELECTION');
  } catch {
    return refused('INVALID_SELECTION');
  }
  record.receipt = { status: 'executing' };
  record.busy = true;
  executing.set(runtime, (executing.get(runtime) ?? 0) + 1);
  let result;
  try {
    effect(record);
    if (request.accept !== false) Reflect.apply(record.callback, undefined, []);
    check(record);
    record.receipt.status = 'settled';
    result = { used: true, closed: true };
  } catch (error) {
    record.receipt.status = 'partial-failure';
    runtime.platform?.console?.warn?.('Native fee NPC settlement stopped', error);
    result = refused(typeof error?.code === 'string' ? error.code : 'FEE_NPC_PARTIAL_FAILURE');
  } finally {
    try {
      record.ports?.finish?.();
    } catch (error) {
      record.receipt.status = 'partial-failure';
      result = refused('FEE_NPC_PARTIAL_FAILURE');
      runtime.platform?.console?.warn?.('Native fee NPC draft cleanup failed', error);
    } finally {
      finish(record);
      record.busy = false;
      executing.set(runtime, Math.max(0, (executing.get(runtime) ?? 1) - 1));
    }
  }
  return result;
}

const checkpointRequire = (condition, message) => {
  if (!condition) throw new TypeError('Host checkpoint: fee NPC ' + message);
};
const checkpointShape = (value, keys) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const checkpointSessionNumber = (value) => {
  if (!identifier(value) || !/^feeNpc:[1-9]\d*$/.test(value)) return null;
  const sequence = Number(value.slice(7));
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
function checkpointView(record) {
  return Object.freeze({
    type: 'feeNpc',
    sessionId: record.sessionId,
    stepRevision: record.stepRevision,
    title: record.title,
    text:
      record.kind === 'gambler'
        ? pendingGamblerPrizeStatus(record.runtime, record.actor, record.npc) === 'self'
          ? '领取之前已付费的奖品？（无需再次付费）'
          : `花费 ${record.fee} 金币抽奖？`
        : `支付 ${record.fee} 金币雇佣佣兵（跟随3层）？`,
    mode: 'options',
    choices: Object.freeze([Object.freeze({ id: 'accept', label: '确认' })]),
  });
}

/** Pure capture. Native source roots are returned separately and never enter the DTO. */
export function snapshotWorldFeeNpcs(runtime) {
  checkpointRequire(!isWorldFeeNpcBusy(runtime), 'execution is in progress');
  const binding = authorities.get(runtime),
    records = [...(binding?.records ?? [])],
    actors = [...new Set([getLocalActor(runtime), ...runtime.players.list()])];
  checkpointRequire(records.length <= 128, 'record capacity exceeded');
  let sequence = Math.max(binding?.sequence ?? 0, sequences.get(runtime) ?? 0);
  checkpointRequire(counter(sequence), 'sequence is invalid');
  const owners = new Set(),
    openSessions = new Map(),
    sources = new Set();
  const pending = records.map((record) => {
    const number = checkpointSessionNumber(record.sessionId);
    checkpointRequire(
      record.runtime === runtime &&
        record.binding === binding &&
        !record.busy &&
        !record.opening &&
        record.locked === true &&
        record.receipt === null &&
        record.occupants.size === 0 &&
        typeof record.callback === 'function' &&
        record.ports &&
        graphCurrent(record) &&
        number !== null &&
        number <= sequence &&
        record.stepRevision === 1 &&
        Number.isSafeInteger(record.fee) &&
        record.fee > 0 &&
        record.fee === record.expectedFee &&
        hostStateKey(record.view) === hostStateKey(checkpointView(record)) &&
        !owners.has(record.actorId),
      'quote is busy or inconsistent',
    );
    owners.add(record.actorId);
    openSessions.set(record.actorId, record.sessionId);
    sources.add(record.npc);
    return {
      actorId: record.actorId,
      npcId: String(record.id),
      sessionId: record.sessionId,
      stepRevision: record.stepRevision,
      kind: record.kind,
      fee: record.fee,
      expectedFee: record.expectedFee,
      title: record.title,
      origin: { ...record.origin },
      locked: true,
      source: {
        kind: 'ground',
        floor: record.floor,
        x: record.x,
        y: record.y,
        ownerId: null,
        carried: false,
      },
      flags: checkpointFlagData(record.flags),
      dataKey: record.dataKey,
    };
  });
  const history = [];
  for (const actor of actors) {
    const receipts = closed.get(actor);
    if (!receipts?.size) continue;
    checkpointRequire(
      nativeMap(receipts) && receipts.size <= 16 && isWorldActor(runtime, actor),
      'closed history has no native actor',
    );
    const entries = [];
    for (const [sessionId, receipt] of receipts) {
      const number = checkpointSessionNumber(sessionId);
      checkpointRequire(
        number !== null &&
          receipt.stepRevision === 1 &&
          typeof receipt.consumed === 'boolean' &&
          openSessions.get(actor.id) !== sessionId,
        'closed receipt is inconsistent',
      );
      sequence = Math.max(sequence, number);
      entries.push({ sessionId, stepRevision: receipt.stepRevision, consumed: receipt.consumed });
    }
    history.push({ actorId: actor.id, records: entries });
  }
  return {
    data: cloneHostData({ sequence, records: pending, closed: history }, checkpointLimits),
    sources: Object.freeze([...sources]),
  };
}

/** Trusted birth-only adoption. The world/source Maps and all actor capabilities already exist. */
export function restoreWorldFeeNpcs(runtime, host, saved, { items, actors } = {}) {
  const data = cloneHostData(saved, checkpointLimits),
    binding = authorities.get(runtime);
  checkpointRequire(
    authorityCurrent(binding) &&
      binding.host === host &&
      binding.depth === 0 &&
      !restoredHosts.has(host) &&
      !isWorldFeeNpcBusy(runtime) &&
      binding.records.size === 0 &&
      binding.sequence === 0 &&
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
        identifier(entry.actorId) &&
        Array.isArray(entry.records) &&
        entry.records.length > 0 &&
        entry.records.length <= 16 &&
        !histories.has(entry.actorId),
      'closed actor history is invalid',
    );
    const actor = actors.get(entry.actorId),
      history = new Map();
    checkpointRequire(
      isWorldActor(runtime, actor) && !closed.get(actor)?.size && !sessions.has(actor),
      'closed actor is not fresh',
    );
    for (const receipt of entry.records) {
      const number = checkpointSessionNumber(receipt.sessionId);
      checkpointRequire(
        checkpointShape(receipt, ['sessionId', 'stepRevision', 'consumed']) &&
          number !== null &&
          number <= data.sequence &&
          receipt.stepRevision === 1 &&
          typeof receipt.consumed === 'boolean' &&
          !history.has(receipt.sessionId),
        'closed receipt is invalid',
      );
      history.set(receipt.sessionId, { stepRevision: receipt.stepRevision, consumed: receipt.consumed });
    }
    histories.set(entry.actorId, { actor, history });
  }
  const planned = data.records.map((entry) => {
    const number = checkpointSessionNumber(entry.sessionId),
      actor = actors.get(entry.actorId),
      npc = items.get(entry.npcId),
      source = entry.source;
    checkpointRequire(
      checkpointShape(entry, [
        'actorId',
        'npcId',
        'sessionId',
        'stepRevision',
        'kind',
        'fee',
        'expectedFee',
        'title',
        'origin',
        'locked',
        'source',
        'flags',
        'dataKey',
      ]) &&
        identifier(entry.actorId) &&
        typeof entry.npcId === 'string' &&
        isWorldActor(runtime, actor) &&
        !owners.has(entry.actorId) &&
        !sessions.has(actor) &&
        !hasWorldActorDialogue(runtime, actor) &&
        !closed.get(actor)?.size &&
        !histories.get(entry.actorId)?.history.has(entry.sessionId) &&
        number !== null &&
        number <= data.sequence &&
        entry.stepRevision === 1 &&
        ['gambler', 'mercenary'].includes(entry.kind) &&
        nativeFeeNpcKind(runtime, npc) === entry.kind &&
        String(own(npc, '唯一标识')) === entry.npcId &&
        Number.isSafeInteger(entry.fee) &&
        entry.fee > 0 &&
        entry.expectedFee === entry.fee &&
        typeof entry.title === 'string' &&
        entry.title.length <= 1024 &&
        own(npc, '名称') === entry.title &&
        entry.locked === true &&
        checkpointShape(entry.origin, ['x', 'y']) &&
        counter(entry.origin.x) &&
        counter(entry.origin.y) &&
        actor.position.x === entry.origin.x &&
        actor.position.y === entry.origin.y &&
        counter(actor.attributes.允许移动) &&
        actor.attributes.允许移动 > 0 &&
        checkpointShape(source, ['kind', 'floor', 'x', 'y', 'ownerId', 'carried']) &&
        source.kind === 'ground' &&
        source.floor === world.当前层数 &&
        source.ownerId === null &&
        source.carried === false &&
        counter(source.x) &&
        counter(source.y) &&
        source.x < world.地牢大小 &&
        source.y < world.地牢大小 &&
        own(npc, 'x') === source.x &&
        own(npc, 'y') === source.y &&
        world.地牢[source.y]?.[source.x]?.关联物品 === npc &&
        getItemOwner(npc) == null &&
        Math.abs(entry.origin.x - source.x) + Math.abs(entry.origin.y - source.y) <= 1 &&
        typeof entry.dataKey === 'string' &&
        dataKey(own(npc, '自定义数据')) === entry.dataKey &&
        Map.prototype.get.call(own(npc, '自定义数据'), feeKey(entry.kind)) === entry.expectedFee &&
        [own(runtime.types, '金币'), own(runtime.types, '炸弹'), own(runtime.types, '佣兵单位')].every(
          (Type) => typeof Type === 'function',
        ),
      'restored quote does not match its original native graph',
    );
    owners.add(entry.actorId);
    const record = createFeeNpcRecord(runtime, binding, actor, npc, entry.kind, {
      fee: entry.fee,
      expectedFee: entry.expectedFee,
      title: entry.title,
      flags: checkpointFlags(npc, entry.flags),
      fingerprint: entry.dataKey,
      sessionId: entry.sessionId,
      stepRevision: entry.stepRevision,
      locked: true,
      origin: { ...entry.origin },
    });
    record.ports = createWorldActorFeeNpcPorts(record);
    const continuation = entry.kind === 'gambler' ? createGamblerSettlement : createMercenarySettlement;
    record.callback = continuation(actor, npc, record.ports, entry.fee);
    record.view = checkpointView(record);
    return record;
  });
  const installed = [];
  try {
    for (const record of planned) {
      sessions.set(record.actor, record);
      binding.records.add(record);
      installed.push(record);
    }
    for (const record of planned) check(record);
    if (planned.length) watch(runtime);
  } catch (error) {
    // Pure index rollback: finish() would incorrectly unlock and notify an unpublished candidate.
    for (const record of installed) {
      if (sessions.get(record.actor) === record) sessions.delete(record.actor);
      binding.records.delete(record);
      record.callback = null;
      record.ports = null;
    }
    throw error;
  }
  for (const { actor, history } of histories.values()) closed.set(actor, history);
  binding.sequence = data.sequence;
  sequences.set(runtime, data.sequence);
  restoredHosts.add(host);
  return planned.length;
}
