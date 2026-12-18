import { isWorldActor } from './actor-rules.js';
import { isWorldActorDowned } from './world-actors.js';
import { isNativeAiName } from '../features/network/ai-identity.js';
import { hasWorldActorDialogue, hasWorldDialogues, isWorldDialogueBusy } from './world-actor-dialogue.js';
import { hasWorldUpgradePhase, beginWorldUpgrade } from './world-actor-upgrade.js';
import { createWorldTeamFloorPorts } from './world-team-floor-ports.js';
import { planTeamFloorArrival } from './team-floor-arrivals.js';
import {
  consumeFloorLocator,
  detachFollowingMercenaries,
  scheduleMercenaryArrival,
} from '../features/player/floor-travel.js';
import { departCurrentFloor, shouldOfferFloorReward } from '../world/floor-transition.js';
import { activateCachedFloor } from '../world/floor-transition-state.js';
import {
  selectSpecialFloor,
  generateSpecialFloor,
  prepareOrdinaryFloor,
} from '../world/floor-transition-generation.js';
import { markLocalIlluminationStale } from './lighting.js';
import { cancelWorldActorWeaponBurst } from './world-actor-weapons.js';
import { advanceWorldFloorEpoch, getWorldFloorEpoch } from './world-floor-lifetime.js';
import { hasWorldActorTrade, hasWorldTrades, isWorldTradeBusy } from './world-party-trade.js';
import { hasWorldTeamRecovery, isWorldTeamRecoveryBusy } from './world-team-recovery.js';
import { canGenerateWorldSpecialFloor } from './world-special-floor-generation.js';
import { armWorldSpecialFloorObjectives } from './world-special-floor-objectives.js';
import {
  armWorldFinalEnding,
  cancelWorldFinalEndingFloorWork,
  consumeWorldEndingContinuation,
  hasWorldEnding,
} from './world-final-ending.js';
import { getItemOwner } from '../features/items/ownership.js';
import { retireWorldSurvivalStoneForActor } from './world-survival-stone.js';
import { cancelWorldTrackingWind } from './world-actor-tracking-wind.js';
import { isTeleportPointList } from '../features/network/teleport-state.js';
import { inspectTeleportMenuAccess } from '../features/teleport/points.js';
import { failWorldActorRoomChallenge } from './room-challenges.js';
import { isPositionAvailable } from '../features/world/item-placement.js';
import { isWorldActorPresent } from './world-actor-presence.js';

const authorities = new WeakMap();
const maxFloorHistory = 64;
const failure = (code) => ({ used: false, code });
const fail = (code) => Object.assign(new Error(code), { code });
const near = (left, right) => Math.max(Math.abs(left.x - right.x), Math.abs(left.y - right.y)) <= 1;

/** Native authority only; the original local floor actor gate remains unchanged. */
export function registerWorldTeamFloorHost(runtime, host, onFailure = () => {}) {
  if (runtime.players?.localIsObserver !== true) return false;
  if (authorities.has(runtime)) throw new Error('Native floor authority already registered');
  const authority = {
    runtime,
    host,
    directory: runtime.players,
    world: runtime.state.world,
    game: runtime.state.game,
    types: runtime.types,
    pending: null,
    executing: null,
    active: true,
    history: new WeakMap(),
    restoredCheckpoint: false,
    onFailure,
    reward: null,
  };
  authorities.set(runtime, authority);
  return true;
}
export function cancelWorldTeamFloorHost(runtime, host) {
  const authority = authorities.get(runtime);
  if (!authority || authority.host !== host) return false;
  authority.active = false;
  authority.pending = null;
  authority.reward = null;
  if (!authority.executing) authorities.delete(runtime);
  return true;
}
function current(authority) {
  const { runtime } = authority;
  return (
    authority.active &&
    authorities.get(runtime) === authority &&
    !runtime.disposed &&
    !authority.host.closed &&
    !runtime.state.network?.联机模式 &&
    runtime.players === authority.directory &&
    runtime.state.world === authority.world &&
    runtime.state.game === authority.game &&
    runtime.types === authority.types
  );
}
export function isWorldTeamFloorBusy(runtime) {
  const authority = authorities.get(runtime);
  return !!(authority?.pending || authority?.executing);
}
export function hasWorldTeamFloorReward(runtime) {
  return authorities.get(runtime)?.reward != null;
}

/** A new run keeps this host, body directory and allocators. No old departure,
 * pending arrival or deferred reward may be erased by this quiet reset. */
export function canResetWorldTeamFloorRun(runtime, host) {
  const authority = authorities.get(runtime);
  return Boolean(
    authority &&
      authority.host === host &&
      runtime.nativeHost === host &&
      current(authority) &&
      !authority.pending &&
      !authority.executing &&
      !authority.reward,
  );
}

export function resetWorldTeamFloorRun(runtime, host) {
  if (!canResetWorldTeamFloorRun(runtime, host)) return false;
  authorities.get(runtime).history = new WeakMap();
  return true;
}

const floorCheckpointCheck = (value, code = 'TEAM_FLOOR_CHECKPOINT_INVALID') => {
  if (!value) throw Object.assign(new TypeError(code), { code });
};
const floorCheckpointText = (value) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
function checkpointDungeon(authority, floor) {
  const dungeon =
    floor === authority.world.当前层数
      ? authority.world.地牢
      : authority.world.所有地牢层.get(floor)?.地牢数组;
  floorCheckpointCheck(
    Number.isSafeInteger(floor) &&
      Array.isArray(dungeon) &&
      dungeon.length > 0 &&
      dungeon.length <= 512 &&
      dungeon.every((row) => Array.isArray(row) && row.length === dungeon.length),
    'TEAM_FLOOR_CHECKPOINT_FLOOR',
  );
  return dungeon;
}
function checkpointPoint(input, size) {
  const point = { x: input?.x, y: input?.y };
  floorCheckpointCheck(
    Number.isSafeInteger(point.x) &&
      Number.isSafeInteger(point.y) &&
      point.x >= 0 &&
      point.y >= 0 &&
      point.x < size &&
      point.y < size,
  );
  return point;
}
function checkpointExploration(visitedRooms, revealedCells, size) {
  floorCheckpointCheck(
    Array.isArray(visitedRooms) &&
      Array.isArray(revealedCells) &&
      visitedRooms.every((id) => Number.isSafeInteger(id)) &&
      new Set(visitedRooms).size === visitedRooms.length &&
      new Set(revealedCells).size === revealedCells.length,
  );
  for (const key of revealedCells) {
    const match = typeof key === 'string' && /^(0|[1-9]\d*),(0|[1-9]\d*)$/.exec(key);
    floorCheckpointCheck(match && Number(match[1]) < size && Number(match[2]) < size);
  }
}
function sameCheckpointSet(set, values) {
  if (!(set instanceof Set) || set.size !== values.length) return false;
  const current = [...set];
  return values.every((value, index) => value === current[index]);
}

/** Personal cached-floor state in its original LRU order; no departure or reward is executed. */
export function snapshotWorldTeamFloors(runtime) {
  floorCheckpointCheck(!runtime.disposed && !runtime.state.network?.联机模式);
  const authority = authorities.get(runtime);
  if (!authority) return { version: 1, histories: [], reward: null };
  floorCheckpointCheck(current(authority), 'TEAM_FLOOR_CHECKPOINT_STALE');
  floorCheckpointCheck(!authority.pending && !authority.executing, 'TEAM_FLOOR_CHECKPOINT_BUSY');
  const actors = authority.directory.list(),
    histories = [];
  floorCheckpointCheck(
    actors.length <= 256 &&
      actors.every((actor) => isWorldActor(runtime, actor)) &&
      new Set(actors.map((actor) => actor.id)).size === actors.length,
  );
  for (const actor of actors) {
    const history = authority.history.get(actor);
    if (!history) continue;
    floorCheckpointCheck(history instanceof Map && history.size <= maxFloorHistory);
    const entries = [...history].map(([floor, record]) => {
      const dungeon = checkpointDungeon(authority, floor);
      floorCheckpointCheck(
        record.dungeon === dungeon &&
          record.visitedRooms instanceof Set &&
          record.revealedCells instanceof Set,
        'TEAM_FLOOR_CHECKPOINT_HISTORY',
      );
      const visitedRooms = [...record.visitedRooms],
        revealedCells = [...record.revealedCells];
      checkpointExploration(visitedRooms, revealedCells, dungeon.length);
      const aliasesCurrent = {
        visitedRooms: record.visitedRooms === actor.visitedRooms,
        revealedCells: record.revealedCells === actor.revealedCells,
      };
      floorCheckpointCheck(
        floor === authority.world.当前层数 || (!aliasesCurrent.visitedRooms && !aliasesCurrent.revealedCells),
        'TEAM_FLOOR_CHECKPOINT_ALIAS',
      );
      return {
        floor,
        position: checkpointPoint(record.position, dungeon.length),
        spawn: checkpointPoint(record.spawn, dungeon.length),
        visitedRooms,
        revealedCells,
        aliasesCurrent,
      };
    });
    histories.push({ actorId: actor.id, entries });
  }
  let reward = null;
  if (authority.reward) {
    const pending = authority.reward;
    floorCheckpointCheck(
      floorCheckpointText(pending.id) &&
        pending.floor === authority.world.当前层数 &&
        pending.dungeon === authority.world.地牢 &&
        Array.isArray(pending.actors) &&
        pending.actors.length <= 256,
      'TEAM_FLOOR_CHECKPOINT_REWARD',
    );
    // The real finalizer already filters departed body references before beginning
    // an upgrade. Preserve that executable membership, not a same-name replacement.
    const actorIds = pending.actors.filter((actor) => isWorldActor(runtime, actor)).map((actor) => actor.id);
    floorCheckpointCheck(new Set(actorIds).size === actorIds.length);
    reward = { rewardId: pending.id, floor: pending.floor, actorIds };
  }
  return { version: 1, histories, reward };
}

/** Fresh registered authority only; import cached references without moving bodies or drawing talents. */
export function restoreWorldTeamFloors(runtime, host, saved, { actors } = {}) {
  floorCheckpointCheck(
    !runtime.disposed &&
      !runtime.state.network?.联机模式 &&
      actors instanceof Map &&
      saved?.version === 1 &&
      Array.isArray(saved.histories),
  );
  const authority = authorities.get(runtime);
  if (!authority) {
    floorCheckpointCheck(saved.histories.length === 0 && saved.reward === null, 'TEAM_FLOOR_CHECKPOINT_HOST');
    return true;
  }
  floorCheckpointCheck(current(authority) && authority.host === host, 'TEAM_FLOOR_CHECKPOINT_HOST');
  floorCheckpointCheck(
    !authority.pending &&
      !authority.executing &&
      !authority.reward &&
      !authority.restoredCheckpoint &&
      authority.directory.list().every((actor) => !authority.history.has(actor)),
    'TEAM_FLOOR_CHECKPOINT_NOT_FRESH',
  );
  const findActor = (id) => {
    const actor = actors.get(id);
    floorCheckpointCheck(
      floorCheckpointText(id) && actor?.id === id && isWorldActor(runtime, actor),
      'TEAM_FLOOR_CHECKPOINT_BODY',
    );
    return actor;
  };
  const history = new WeakMap(),
    owners = new Set();
  for (const data of saved.histories) {
    const actor = findActor(data.actorId),
      entries = new Map();
    floorCheckpointCheck(
      !owners.has(actor) && Array.isArray(data.entries) && data.entries.length <= maxFloorHistory,
    );
    owners.add(actor);
    for (const input of data.entries) {
      const dungeon = checkpointDungeon(authority, input.floor),
        aliases = input.aliasesCurrent;
      floorCheckpointCheck(
        !entries.has(input.floor) &&
          aliases &&
          typeof aliases.visitedRooms === 'boolean' &&
          typeof aliases.revealedCells === 'boolean' &&
          (input.floor === authority.world.当前层数 || (!aliases.visitedRooms && !aliases.revealedCells)),
        'TEAM_FLOOR_CHECKPOINT_ALIAS',
      );
      checkpointExploration(input.visitedRooms, input.revealedCells, dungeon.length);
      if (aliases.visitedRooms)
        floorCheckpointCheck(
          sameCheckpointSet(actor.visitedRooms, input.visitedRooms),
          'TEAM_FLOOR_CHECKPOINT_ALIAS',
        );
      if (aliases.revealedCells)
        floorCheckpointCheck(
          sameCheckpointSet(actor.revealedCells, input.revealedCells),
          'TEAM_FLOOR_CHECKPOINT_ALIAS',
        );
      entries.set(input.floor, {
        dungeon,
        position: checkpointPoint(input.position, dungeon.length),
        spawn: checkpointPoint(input.spawn, dungeon.length),
        visitedRooms: aliases.visitedRooms ? actor.visitedRooms : new Set(input.visitedRooms),
        revealedCells: aliases.revealedCells ? actor.revealedCells : new Set(input.revealedCells),
      });
    }
    history.set(actor, entries);
  }
  let reward = null;
  if (saved.reward !== null) {
    const data = saved.reward;
    floorCheckpointCheck(
      data &&
        floorCheckpointText(data.rewardId) &&
        data.floor === authority.world.当前层数 &&
        Array.isArray(data.actorIds) &&
        data.actorIds.length <= 256 &&
        new Set(data.actorIds).size === data.actorIds.length,
      'TEAM_FLOOR_CHECKPOINT_REWARD',
    );
    reward = {
      id: data.rewardId,
      floor: data.floor,
      dungeon: authority.world.地牢,
      actors: data.actorIds.map(findActor),
    };
  }
  // Allocation and reference checks precede this silent install. In particular,
  // an empty deferred reward remains pending until its original finalizer runs.
  authority.history = history;
  authority.reward = reward;
  authority.restoredCheckpoint = true;
  return true;
}
function ready(runtime, actor) {
  return (
    isWorldActor(runtime, actor) &&
    isWorldActorPresent(runtime, actor) &&
    !hasWorldActorTrade(runtime, actor) &&
    !isWorldTradeBusy(runtime) &&
    actor.attributes.当前生命值 > 0 &&
    actor.attributes.允许移动 === 0 &&
    !actor.isGrappling &&
    !actor.isTeleporting &&
    !actor.isPlacingObstacle &&
    !actor.itemTargetHandler &&
    !hasWorldActorDialogue(runtime, actor)
  );
}
function sourceAt(authority, actor) {
  const world = authority.world,
    point = actor.position;
  const cell = world.地牢[point.y]?.[point.x];
  const tag = cell?.类型,
    types = authority.runtime.data.单元格类型;
  const target =
    tag === types.楼梯下楼 ? world.当前层数 + 1 : tag === types.楼梯上楼 ? world.当前层数 - 1 : null;
  return Number.isSafeInteger(target) && target >= 0 && cell instanceof authority.types.单元格
    ? { cell, x: point.x, y: point.y, target, tag }
    : null;
}

function followsStairLeader(leader, member) {
  return !isNativeAiName(leader.id) && isNativeAiName(member.id);
}

function readyAtStairs(runtime, leader, member, source) {
  if (followsStairLeader(leader, member))
    return isWorldActorDowned(runtime, member) || ready(runtime, member);
  return ready(runtime, member) && near(source, member.position);
}

function readyForTeamTeleport(authority, leader, member, source) {
  if (followsStairLeader(leader, member))
    return readyAtStairs(authority.runtime, leader, member, source);
  return endingMemberReady(authority, member) && near(source, member.position);
}

/** A landing/F intent nominates its actual current stairs, never a client-authored floor number. */
export function requestWorldTeamStairs(runtime, actor, expectedFloor = undefined) {
  const authority = authorities.get(runtime);
  if (!authority) return null;
  if (!current(authority) || !isWorldActor(runtime, actor) || !isWorldActorPresent(runtime, actor))
    return failure('INVALID_ACTOR');
  if (
    hasWorldTeamRecovery(runtime) ||
    isWorldTeamRecoveryBusy(runtime) ||
    isWorldTradeBusy(runtime) ||
    isWorldTeamFloorBusy(runtime) ||
    hasWorldTeamFloorReward(runtime) ||
    hasWorldUpgradePhase(runtime)
  )
    return failure('BUSY');
  const source = sourceAt(authority, actor);
  if (!source) return failure('NO_STAIRS');
  if (expectedFloor !== undefined && expectedFloor !== source.target) return failure('STALE_STAIRS');
  const actors = authority.directory.list();
  if (!actors.length || actors.length > 256 || !actors.every((member) => isWorldActor(runtime, member)))
    return failure('INVALID_TEAM');
  if (isNativeAiName(actor.id) && actors.some(
    (member) => !isNativeAiName(member.id) && isWorldActorPresent(runtime, member),
  ))
    return failure('TEAM_HUMAN_LEADS');
  const missing = actors.filter(
    (member) =>
      isWorldActorPresent(runtime, member) && !readyAtStairs(runtime, actor, member, source),
  );
  if (missing.length) {
    const data = { floor: source.target, missing: missing.map((member) => member.id) };
    runtime.events?.emit?.('team:waiting', data);
    for (const member of actors)
      runtime.events?.emit?.('actor:notification', {
        id: member.id,
        content: `全队到齐并可行动后才能换层，还差：${data.missing.join('、')}`,
        type: '警告',
      });
    return failure('TEAM_WAITING');
  }
  authority.pending = {
    source,
    actor,
    actors,
    dungeon: authority.world.地牢,
    floor: authority.world.当前层数,
    layers: authority.world.所有地牢层,
    roots: actors.map((member) => ({
      actor: member,
      attributes: member.attributes,
      inventory: member.inventory,
      equipment: member.equipment,
      permanent: member.permanentBuffs,
      initial: member.initialAttributes,
    })),
  };
  return { used: true, queued: true };
}

/** Explicit developer command: the room remains one shared floor for the whole team. */
export function requestWorldDeveloperFloor(runtime, actor, target) {
  const authority = authorities.get(runtime);
  if (
    !authority ||
    !current(authority) ||
    runtime.nativeHost !== authority.host ||
    actor?.attributes?.开发者模式 !== true ||
    !isWorldActor(runtime, actor) ||
    !Number.isSafeInteger(target) ||
    target < 0 ||
    target > 10000
  )
    return failure('INVALID_DEVELOPER_FLOOR');
  if (target === authority.world.当前层数) return { used: true, unchanged: true };
  if (endingFloorBlocked(runtime, authority)) return failure('BUSY');
  const actors = authority.directory.list();
  if (
    !actors.length ||
    !actors.every((member) => !isWorldActorPresent(runtime, member) || ready(runtime, member))
  )
    return failure('ACTOR_BUSY');
  authority.pending = {
    source: { kind: 'developer', target, x: actor.position.x, y: actor.position.y },
    actor,
    actors,
    dungeon: authority.world.地牢,
    floor: authority.world.当前层数,
    epoch: getWorldFloorEpoch(runtime),
    layers: authority.world.所有地牢层,
    roots: actors.map((member) => ({
      actor: member,
      attributes: member.attributes,
      inventory: member.inventory,
      equipment: member.equipment,
      permanent: member.permanentBuffs,
      initial: member.initialAttributes,
    })),
  };
  return { used: true, queued: true };
}

function teleportAccess(authority, actor = undefined) {
  const { world, game } = authority;
  return (
    game.游戏状态 === '游戏中' &&
    !game.生存挑战激活 &&
    !world.当前天气效果.includes('诡魅') &&
    inspectTeleportMenuAccess({
      world: { currentFloor: world.当前层数, currentWeather: world.当前天气效果 },
      game: {
        developerMode: actor?.attributes?.开发者模式 === true || game.开发者模式,
        customTeleportDisabled: game.自定义游戏设置.禁用传送菜单,
        globalTeleportDisabled: game.自定义全局设置.禁用传送菜单,
        survivalChallenge: game.生存挑战激活,
        mode: game.游戏状态,
      },
      effects: { notify: () => undefined },
    }).allowed
  );
}

function teleportSourceCurrent(authority, job) {
  const { world, game, runtime } = authority,
    source = job.source,
    point = source.point;
  return (
    current(authority) &&
    runtime.nativeHost === authority.host &&
    source.kind === 'teleport' &&
    teleportAccess(authority, job.actor) &&
    world.地牢 === job.dungeon &&
    world.当前层数 === job.floor &&
    getWorldFloorEpoch(runtime) === job.epoch &&
    world.所有地牢层 === job.layers &&
    game.自定义游戏设置 === source.settings &&
    game.自定义全局设置 === source.globalSettings &&
    job.actor.teleportPoints === source.points &&
    isTeleportPointList(source.points) &&
    source.points.includes(point) &&
    point.id === source.pointId &&
    point.名称 === source.pointName &&
    point.层数 === source.target &&
    point.x === source.destination.x &&
    point.y === source.destination.y &&
    world.所有地牢层.get(source.target) === source.cached &&
    source.cached.地牢数组 === source.targetDungeon &&
    source.targetDungeon[point.y]?.[point.x] === source.targetCell &&
    job.actor.position.x === source.x &&
    job.actor.position.y === source.y
  );
}

/** Only a destination currently owned by this actor can nominate a cached native floor. */
export function requestWorldTeamTeleport(runtime, actor, point) {
  const authority = authorities.get(runtime);
  if (
    !authority ||
    !current(authority) ||
    runtime.nativeHost !== authority.host ||
    !isWorldActor(runtime, actor) ||
    !isWorldActorPresent(runtime, actor)
  )
    return failure('INVALID_ACTOR');
  if (endingFloorBlocked(runtime, authority) || !teleportAccess(authority, actor)) return failure('BUSY');
  const points = actor.teleportPoints,
    cached = authority.world.所有地牢层.get(point?.层数);
  if (
    !isTeleportPointList(points) ||
    !points.includes(point) ||
    point.层数 === authority.world.当前层数 ||
    !cached
  )
    return failure('NO_TELEPORT_POINT');
  if (
    !Array.isArray(cached.地牢数组) ||
    !cached.地牢数组.length ||
    cached.地牢数组.length > 512 ||
    !cached.地牢数组.every((row) => Array.isArray(row) && row.length === cached.地牢数组.length)
  )
    return failure('TELEPORT_BLOCKED');
  const actors = authority.directory.list();
  if (!actors.length || actors.length > 64 || !actors.every((member) => isWorldActor(runtime, member)))
    return failure('INVALID_TEAM');
  const missing = actors.filter(
    (member) =>
      isWorldActorPresent(runtime, member) &&
      !readyForTeamTeleport(authority, actor, member, actor.position),
  );
  if (missing.length) {
    runtime.events?.emit?.('team:waiting', {
      floor: point.层数,
      missing: missing.map((member) => member.id),
    });
    for (const member of actors)
      runtime.events?.emit?.('actor:notification', {
        id: member.id,
        content: `跨层传送需要全队到齐并可行动，还差：${missing.map((member) => member.id).join('、')}`,
        type: '警告',
      });
    return failure('TEAM_WAITING');
  }
  const destination = { x: point.x, y: point.y };
  const cellTypes = runtime.data.单元格类型;
  // Cached single-player teleport uses the original requested-coordinate test, then its
  // stored-position fallback. A one-body server must not add team spawn geometry to that rule.
  const usable = isPositionAvailable(
    actor,
    {
      world: { dungeon: cached.地牢数组, dungeonSize: cached.地牢数组.length },
      cellTypes: { room: cellTypes.房间, corridor: cellTypes.走廊, door: cellTypes.门 },
    },
    destination.x,
    destination.y,
    false,
  );
  const arrival = usable ? destination : cached.玩家位置;
  if (
    !Number.isSafeInteger(arrival?.x) ||
    !Number.isSafeInteger(arrival?.y) ||
    !cached.地牢数组[arrival.y]?.[arrival.x]
  )
    return failure('TELEPORT_BLOCKED');
  // Use the same four-way geometry and placement policy as ordinary team arrivals, without
  // publishing the cached grid or moving any body during this admission/preflight phase.
  const arrivingActors = actors.filter((member) => isWorldActorPresent(runtime, member));
  if (
    arrivingActors.length > 1 &&
    !planTeamFloorArrival(runtime, arrivingActors, arrival, new Map(), {
      cachedFloor: point.层数,
      anchorActor: actor,
    })
  )
    return failure('TELEPORT_BLOCKED');
  const job = {
    source: {
      kind: 'teleport',
      point,
      pointId: point.id,
      pointName: point.名称,
      points,
      target: point.层数,
      destination,
      arrival: { ...arrival },
      x: actor.position.x,
      y: actor.position.y,
      cached,
      targetDungeon: cached.地牢数组,
      targetCell: cached.地牢数组[point.y]?.[point.x],
      settings: authority.game.自定义游戏设置,
      globalSettings: authority.game.自定义全局设置,
    },
    actor,
    actors,
    dungeon: authority.world.地牢,
    floor: authority.world.当前层数,
    epoch: getWorldFloorEpoch(runtime),
    layers: authority.world.所有地牢层,
    roots: actors.map((member) => ({
      actor: member,
      attributes: member.attributes,
      inventory: member.inventory,
      equipment: member.equipment,
      permanent: member.permanentBuffs,
      initial: member.initialAttributes,
      position: member.position,
      spawn: member.spawnPosition,
      teleportPoints: member.teleportPoints,
    })),
  };
  if (!teleportSourceCurrent(authority, job) || endingFloorBlocked(runtime, authority))
    return failure('STALE_TELEPORT');
  authority.pending = job;
  return { used: true, queued: true };
}

function endingFloorBlocked(runtime, authority, executing = null) {
  return Boolean(
    authority.pending ||
      (authority.executing && authority.executing !== executing) ||
      authority.reward ||
      hasWorldUpgradePhase(runtime) ||
      hasWorldTeamRecovery(runtime) ||
      isWorldTeamRecoveryBusy(runtime) ||
      hasWorldTrades(runtime) ||
      isWorldTradeBusy(runtime) ||
      hasWorldDialogues(runtime) ||
      isWorldDialogueBusy(runtime) ||
      hasWorldEnding(runtime),
  );
}

function endingMemberReady(authority, actor) {
  return ready(authority.runtime, actor) && authority.host.protocol?.isActorReady?.(actor.id) === true;
}

function endingSourceCurrent(authority, job) {
  const { runtime, world, types } = authority;
  const source = job.source,
    original = source.original,
    item = source.item;
  if (
    !current(authority) ||
    runtime.nativeHost !== authority.host ||
    authority.directory.localIsObserver !== true ||
    source.kind !== 'ending' ||
    job.floor !== 15 ||
    source.target !== 16 ||
    world.当前层数 !== 15 ||
    world.地牢 !== job.dungeon ||
    getWorldFloorEpoch(runtime) !== job.epoch ||
    !Array.isArray(job.dungeon) ||
    job.dungeon.length < 1 ||
    job.dungeon.length > 512 ||
    world.地牢大小 !== job.dungeon.length ||
    !job.dungeon.every((row) => Array.isArray(row) && row.length === job.dungeon.length) ||
    !Number.isSafeInteger(source.x) ||
    !Number.isSafeInteger(source.y) ||
    source.x < 0 ||
    source.y < 0 ||
    source.x >= job.dungeon.length ||
    source.y >= job.dungeon.length ||
    types.奖杯物品 !== source.itemType ||
    types.单元格 !== source.cellType ||
    typeof types.奖杯物品 !== 'function' ||
    typeof types.单元格 !== 'function' ||
    typeof source.uid !== 'symbol' ||
    String(source.uid) !== source.id ||
    !item ||
    Object.getPrototypeOf(item) !== types.奖杯物品.prototype ||
    !original ||
    original.item !== item ||
    original.uid !== source.uid ||
    original.id !== source.id ||
    original.x !== source.x ||
    original.y !== source.y ||
    item.唯一标识 !== source.uid ||
    item.x !== source.x ||
    item.y !== source.y ||
    getItemOwner(item) ||
    typeof source.method !== 'function' ||
    types.奖杯物品.prototype.尝试互动 !== source.method ||
    item.尝试互动 !== source.method ||
    !source.cell ||
    job.dungeon[source.y]?.[source.x] !== source.cell ||
    Object.getPrototypeOf(source.cell) !== types.单元格.prototype ||
    source.cell.关联物品 !== item ||
    source.cell.类型 !== source.tag
  )
    return false;
  let claims = 0;
  for (const row of job.dungeon)
    for (const cell of row) {
      const candidate = cell?.关联物品;
      if (candidate && String(candidate.唯一标识) === source.id) {
        if (cell !== source.cell || candidate !== item) return false;
        claims++;
      }
    }
  return claims === 1;
}

/** Only the ending domain's one-use, non-wire token can nominate a real trophy departure. */
export function requestWorldTeamVictoryContinuation(runtime, host, actor, token) {
  const authority = authorities.get(runtime);
  if (
    !authority ||
    authority.host !== host ||
    runtime.nativeHost !== host ||
    !current(authority) ||
    !isWorldActor(runtime, actor)
  )
    return failure('INVALID_ACTOR');
  if (endingFloorBlocked(runtime, authority)) return failure('BUSY');
  const prepared = consumeWorldEndingContinuation(runtime, host, actor, token);
  const actors = [...prepared.actors],
    cohort = authority.directory.list();
  if (
    prepared.floor !== 15 ||
    prepared.target !== 16 ||
    prepared.dungeon !== authority.world.地牢 ||
    !actors.length ||
    actors.length > 64 ||
    !actors.includes(actor) ||
    new Set(actors).size !== actors.length ||
    new Set(actors.map((member) => member.id)).size !== actors.length ||
    cohort.length !== actors.length ||
    !cohort.every((member) => actors.includes(member)) ||
    !actors.every((member) => !isWorldActorPresent(runtime, member) || endingMemberReady(authority, member))
  )
    return failure('INVALID_TEAM');
  const original = prepared.source,
    cell = prepared.dungeon[original.y]?.[original.x];
  const job = {
    source: Object.freeze({
      kind: 'ending',
      original,
      item: original.item,
      uid: original.uid,
      id: original.id,
      x: original.x,
      y: original.y,
      cell,
      tag: cell?.类型,
      target: 16,
      itemType: authority.types.奖杯物品,
      cellType: authority.types.单元格,
      method: authority.types.奖杯物品.prototype.尝试互动,
    }),
    actor,
    actors,
    dungeon: prepared.dungeon,
    floor: 15,
    epoch: getWorldFloorEpoch(runtime),
    layers: authority.world.所有地牢层,
    roots: actors.map((member) => ({
      actor: member,
      attributes: member.attributes,
      inventory: member.inventory,
      equipment: member.equipment,
      permanent: member.permanentBuffs,
      initial: member.initialAttributes,
      position: member.position,
      spawn: member.spawnPosition,
    })),
  };
  if (
    !(job.layers instanceof Map) ||
    !endingSourceCurrent(authority, job) ||
    endingFloorBlocked(runtime, authority)
  )
    return failure('STALE_ENDING_SOURCE');
  authority.pending = job;
  return { used: true, queued: true };
}

function actorsCurrent(authority, job) {
  return (
    current(authority) &&
    authority.world.所有地牢层 === job.layers &&
    authority.directory.list().length === job.actors.length &&
    job.roots.every(
      (root) =>
        isWorldActor(authority.runtime, root.actor) &&
        root.actor.attributes === root.attributes &&
        root.actor.inventory === root.inventory &&
        root.actor.equipment === root.equipment &&
        root.actor.permanentBuffs === root.permanent &&
        root.actor.initialAttributes === root.initial,
    ) &&
    (job.source.kind !== 'teleport' ||
      job.roots.every((root) => root.actor.teleportPoints === root.teleportPoints)) &&
    (!['ending', 'teleport'].includes(job.source.kind) ||
      job.actors.every(
        (actor) =>
          !isWorldActorPresent(authority.runtime, actor) ||
          authority.host.protocol?.isActorReady?.(actor.id) === true,
      ))
  );
}
function remember(authority, actor, floor, dungeon) {
  let history = authority.history.get(actor);
  if (!history) authority.history.set(actor, (history = new Map()));
  history.delete(floor);
  history.set(floor, {
    dungeon,
    position: { ...actor.position },
    spawn: { ...actor.spawnPosition },
    visitedRooms: actor.visitedRooms,
    revealedCells: actor.revealedCells,
  });
  while (history.size > maxFloorHistory) history.delete(history.keys().next().value);
}

/** An arrival dialogue may finish before the reward starts; never await that future intent. */
export function settleWorldTeamFloorReward(runtime, host) {
  const authority = authorities.get(runtime),
    reward = authority?.reward;
  if (!reward || authority.host !== host) return null;
  if (
    !current(authority) ||
    authority.world.地牢 !== reward.dungeon ||
    authority.world.当前层数 !== reward.floor
  ) {
    authority.reward = null;
    return failure('STALE_FLOOR_REWARD');
  }
  // A postponed offer follows the active upgrade's actor:down retirement policy.
  // Keep each living body's original awaiting source, not a dead participant that
  // can never become ready and would otherwise strand all-down recovery behind BUSY.
  const actors = reward.actors.filter(
    (actor) =>
      isWorldActor(runtime, actor) &&
      isWorldActorPresent(runtime, actor) &&
      !isWorldActorDowned(runtime, actor),
  );
  reward.actors = actors;
  if (!actors.length) {
    authority.reward = null;
    return failure('INVALID_TEAM');
  }
  if (!actors.every((actor) => ready(runtime, actor))) return failure('ACTOR_BUSY');
  const result = beginWorldUpgrade(
    runtime,
    reward.id,
    actors.map((actor) => actor.id),
  );
  if (result.started || result.code !== 'ACTOR_BUSY') authority.reward = null;
  return result;
}

/** Commit generation/arrival on the current FIFO task, then return a pending upgrade phase. */
export async function settleWorldTeamFloor(runtime, host) {
  if (isWorldTradeBusy(runtime)) return failure('BUSY');
  const authority = authorities.get(runtime),
    job = authority?.pending;
  if (!job || authority.host !== host) return null;
  authority.pending = null;
  authority.executing = job;
  try {
    const world = authority.world,
      ending = job.source.kind === 'ending',
      developer = job.source.kind === 'developer',
      teleport = job.source.kind === 'teleport';
    if (
      !actorsCurrent(authority, job) ||
      world.地牢 !== job.dungeon ||
      world.当前层数 !== job.floor ||
      (developer
        ? job.actor.attributes.开发者模式 !== true || getWorldFloorEpoch(runtime) !== job.epoch
        : ending
          ? !endingSourceCurrent(authority, job)
          : teleport
            ? !teleportSourceCurrent(authority, job)
            : sourceAt(authority, job.actor)?.cell !== job.source.cell) ||
      !job.actors.every(
        (actor) =>
          !isWorldActorPresent(runtime, actor) ||
          (ending
            ? endingMemberReady(authority, actor)
            : teleport
              ? readyForTeamTeleport(authority, job.actor, actor, job.source)
              : developer
                ? ready(runtime, actor)
                : readyAtStairs(runtime, job.actor, actor, job.source)),
      ) ||
      !job.actors.some((actor) => isWorldActorPresent(runtime, actor)) ||
      ((ending || teleport) &&
        (endingFloorBlocked(runtime, authority, job) ||
          job.roots.some(
            (root) => root.actor.position !== root.position || root.actor.spawnPosition !== root.spawn,
          ))) ||
      !(job.layers instanceof Map)
    )
      return failure(ending ? 'STALE_ENDING_SOURCE' : teleport ? 'STALE_TELEPORT' : 'STALE_STAIRS');
    const ports = new Map(
      job.actors.map((actor) => [actor, createWorldTeamFloorPorts(runtime, actor, () => current(authority))]),
    );
    const leaderPorts = ports.get(job.actor),
      carried = new Map(),
      ownedMercenaries = new Map();
    const isNew = !job.layers.has(job.source.target);
    const specialPolicy =
      isNew && selectSpecialFloor({ game: authority.game, world: { 当前层数: job.source.target } });
    if (
      specialPolicy &&
      !canGenerateWorldSpecialFloor(runtime, job.actor, specialPolicy.generator, job.source.target)
    )
      return failure('UNSUPPORTED_SPECIAL_GENERATOR');
    for (const actor of job.actors)
      for (const item of new Set([...actor.inventory.values(), ...actor.equipment.values()]))
        cancelWorldActorWeaponBurst(item);
    // Restore the captured ring before changing its floor epoch or detaching
    // any owned stash source. A voluntary departure cancels, never pays rewards.
    for (const actor of job.actors) retireWorldSurvivalStoneForActor(runtime, actor, 'floor');
    // All physical bodies travel together. A second occupant must not keep a vacated
    // room active in the floor cache, even when the leader was in another room.
    for (const room of world.房间列表) {
      if (room?.类型 !== '挑战房间' || !room.挑战状态?.进行中) continue;
      failWorldActorRoomChallenge(runtime, job.actor, room, () => current(authority), { wholeTeam: true });
    }
    // The original ring has been restored. Retire its captured wind heads while
    // the old epoch/roster are still authoritative, before they enter the cache.
    cancelWorldTrackingWind(runtime);
    // Quiet-detach registered mercenaries while their original floor epoch is
    // still valid. The legacy travel kernels below see only legacy units; the
    // managed ones retain real owners and cannot be killed then reinserted dead.
    for (const actor of job.actors) ownedMercenaries.set(actor, ports.get(actor).mercenary.owned.detach());
    cancelWorldFinalEndingFloorWork(runtime, host);
    advanceWorldFloorEpoch(runtime);
    for (const actor of job.actors) {
      remember(authority, actor, job.floor, job.dungeon);
      consumeFloorLocator(ports.get(actor), job.source.target);
      if (actor !== job.actor) {
        carried.set(actor, detachFollowingMercenaries(ports.get(actor).mercenary));
        actor.summons = [];
      }
    }
    const departure = departCurrentFloor(leaderPorts, job.source.target, false, !teleport);
    carried.set(job.actor, departure.mercenaries);
    // A floor swap is not a runtime/platform reset. Deferred native work must
    // reach its own guarded finalizer instead of losing its cancellation bookkeeping.
    if (!isNew)
      activateCachedFloor(
        leaderPorts,
        job.source.target,
        departure.mercenaries,
        teleport ? job.source.destination : null,
      );
    else {
      const policy = selectSpecialFloor(leaderPorts);
      // Keep cached history's exploration containers intact. A fresh producer
      // must not interpret old room IDs as visits in its new dungeon.
      for (const actor of job.actors) {
        actor.visitedRooms = new Set();
        actor.revealedCells = new Set();
      }
      if (policy) {
        generateSpecialFloor(leaderPorts, policy);
      } else {
        prepareOrdinaryFloor(leaderPorts);
        for (const actor of job.actors) {
          if (actor === job.actor) continue;
          if (world.当前层数 === 0) actor.activePets = [];
          if (actor.attributes.初始能量加成 > 0)
            actor.attributes.当前能量值 = Math.min(
              100,
              actor.attributes.当前能量值 +
                (actor.attributes.初始能量加成 / authority.game.自定义全局设置.初始能量值) * 100,
            );
        }
        await Reflect.apply(leaderPorts.effects.getGenerateDungeon(job.actor), undefined, []);
      }
      Object.assign(job.actor.position, job.actor.spawnPosition);
    }
    if (!isNew && selectSpecialFloor(leaderPorts)) armWorldSpecialFloorObjectives(runtime, host);
    armWorldFinalEnding(runtime, host);
    if (!actorsCurrent(authority, job)) throw fail('FLOOR_AUTHORITY_EXPIRED');
    const initialVisits = isNew ? new Set(job.actor.visitedRooms) : null;
    const preferred = new Map(),
      records = new Map();
    for (const actor of job.actors) {
      const record = authority.history.get(actor)?.get(job.source.target);
      if (record?.dungeon === world.地牢) {
        records.set(actor, record);
        if (!teleport && (ending || developer || !followsStairLeader(job.actor, actor)))
          preferred.set(actor, record.position);
      }
    }
    const presentActors = job.actors.filter((actor) => isWorldActorPresent(runtime, actor));
    const positions =
      teleport && presentActors.length === 1
        ? new Map([[job.actor, { ...job.source.arrival }]])
        : planTeamFloorArrival(
            runtime,
            presentActors,
            teleport ? job.source.arrival : job.actor.position,
            preferred,
            teleport ? { anchorActor: job.actor } : undefined,
          );
    if (!positions || !actorsCurrent(authority, job)) throw fail('NO_TEAM_SPAWN');
    const spawn = { ...job.actor.spawnPosition };
    for (const actor of job.actors) {
      const record = records.get(actor);
      Object.assign(actor.position, positions.get(actor) ?? spawn);
      Object.assign(actor.spawnPosition, record?.spawn ?? spawn);
      actor.visitedRooms =
        record?.visitedRooms ?? new Set(isWorldActorPresent(runtime, actor) ? (initialVisits ?? []) : []);
      actor.revealedCells = record?.revealedCells ?? new Set();
    }
    markLocalIlluminationStale(runtime);
    runtime.events?.emit?.('team:arrived', {
      floor: world.当前层数,
      players: presentActors.map((actor) => ({ id: actor.id, ...actor.position })),
    });
    armWorldFinalEnding(runtime, host);
    for (const actor of job.actors) {
      if (!actorsCurrent(authority, job)) throw fail('FLOOR_AUTHORITY_EXPIRED');
      const position = actor.position;
      if (isWorldActorPresent(runtime, actor))
        runtime.rules.turns.处理玩家着陆效果.call(
          undefined,
          position.x,
          position.y,
          position.x,
          position.y,
          actor,
        );
      if (isNew || actor !== job.actor)
        scheduleMercenaryArrival(ports.get(actor).mercenary, carried.get(actor));
      ports.get(actor).mercenary.owned.schedule(ownedMercenaries.get(actor));
    }
    let upgrade = null;
    if (shouldOfferFloorReward(leaderPorts, job.source.target, departure.previousFloor, !teleport, isNew)) {
      const rewardActors = presentActors.filter((actor) => !isWorldActorDowned(runtime, actor));
      upgrade = beginWorldUpgrade(
        runtime,
        `floor:${job.source.target}`,
        rewardActors.map((actor) => actor.id),
      );
      if (!upgrade.started && upgrade.code === 'ACTOR_BUSY') {
        authority.reward = {
          id: `floor:${job.source.target}`,
          actors: rewardActors,
          dungeon: world.地牢,
          floor: world.当前层数,
        };
        for (const actor of job.actors)
          runtime.events?.emit?.('actor:notification', {
            id: actor.id,
            content: '到达后的交互结束后，全队将选择升级天赋。',
            type: '信息',
          });
      }
    }
    if (teleport)
      runtime.events?.emit?.('actor:logging', {
        id: job.actor.id,
        content: `已传送到 ${job.source.pointName}`,
        type: '信息',
      });
    return { transitioned: true, floor: world.当前层数, isNew, upgrade };
  } catch (error) {
    // Generation/native effects are not a rollback transaction. Retire the authority on
    // partial failure instead of exposing an overlapping or half-committed live room.
    authority.active = false;
    try {
      authority.onFailure(error);
    } finally {
      host.dispose();
    }
    throw error;
  } finally {
    authority.executing = null;
    if (!authority.active && authorities.get(runtime) === authority) authorities.delete(runtime);
  }
}
