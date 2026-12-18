import { isWorldActor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { captureWorldTeamRestartRecovery } from './world-actor-respawn.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { getSkeletonMinion } from './world-actor-minions.js';
import { getNativeSeedPlant } from './world-actor-seed-plants.js';
import { getChargedWandPlant } from './world-actor-charged-plants.js';
import { getConsumableWorldEffect } from './world-actor-consumable-effects.js';
import { createWorldTeamFloorPorts } from './world-team-floor-ports.js';
import { canResetWorldTeamFloorRun, resetWorldTeamFloorRun } from './world-team-floor-transition.js';
import { canResetWorldUpgradeRun, resetWorldUpgradeRun } from './world-actor-upgrade.js';
import { canGenerateWorldDungeon, getWorldDungeonGenerationMode } from './world-dungeon-generation.js';
import { departCurrentFloor } from '../world/floor-transition.js';
import { prepareOrdinaryFloor, finishOrdinaryFloor } from '../world/floor-transition-generation.js';
import { planTeamFloorArrival } from './team-floor-arrivals.js';
import { markLocalIlluminationStale } from './lighting.js';
import { grantWorldActorProfessionStartingItem } from './world-actor-professions.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { runtimeDateNow } from './runtime-clock.js';

const plans = new WeakMap(),
  failures = new WeakMap(),
  executing = new WeakSet();
const mapEntries = Map.prototype.entries,
  mapClear = Map.prototype.clear,
  setClear = Set.prototype.clear;
const fail = (code) => Object.assign(new Error(code), { code });
const sameArray = (left, right) =>
  left.length === right.length && left.every((value, index) => value === right[index]);
const nativeMap = (value) =>
  value instanceof Map &&
  Object.getPrototypeOf(value) === Map.prototype &&
  Reflect.ownKeys(value).length === 0;
const dataList = (value) =>
  Array.isArray(value) &&
  Object.getPrototypeOf(value) === Array.prototype &&
  Reflect.ownKeys(value).every(
    (key) =>
      key === 'length' ||
      (typeof key === 'string' &&
        /^(0|[1-9]\d*)$/.test(key) &&
        Number(key) < value.length &&
        Object.hasOwn(Object.getOwnPropertyDescriptor(value, key) ?? {}, 'value')),
  ) &&
  Array.from({ length: value.length }, (_, index) => Object.hasOwn(value, index)).every(Boolean);
const ownData = (object, key) => {
  const field = object && Object.getOwnPropertyDescriptor(object, key);
  if (!field || !Object.hasOwn(field, 'value')) throw fail('TEAM_RESTART_UNSUPPORTED_SOURCE_FIELD');
  return field.value;
};
const pointInside = (point, size) =>
  Number.isSafeInteger(point?.x) &&
  Number.isSafeInteger(point?.y) &&
  point.x >= 0 &&
  point.y >= 0 &&
  point.x < size &&
  point.y < size;
const bodyRoots = [
  'position',
  'spawnPosition',
  'playerAnimation',
  'inventory',
  'equipment',
  'initialAttributes',
  'permanentBuffs',
  'petStatuses',
  'activeScrolls',
];
const keptScalars = ['profession', 'totalTurns', 'totalDamageTaken', 'checkpoint'];

function reject(runtime, code) {
  failures.set(runtime, code);
  return null;
}

export function getWorldTeamRestartFailureCode(runtime) {
  return failures.get(runtime) ?? null;
}

function bindingCurrent(record) {
  const { runtime, world, game } = record;
  return (
    !runtime.disposed &&
    runtime.nativeHost === record.host &&
    !record.host.closed &&
    record.current() === true &&
    runtime.state === record.state &&
    runtime.state.world === world &&
    runtime.state.game === game &&
    runtime.players === record.directory &&
    runtime.types === record.types &&
    runtime.data === record.data &&
    runtime.rules === record.rules &&
    runtime.platform === record.platform &&
    !runtime.state.network?.联机模式
  );
}

function current(record, verifyInputs = true) {
  const { runtime, world, game } = record;
  return (
    bindingCurrent(record) &&
    game.游戏状态 === record.gamePhase &&
    game.自定义游戏设置 === record.settings &&
    game.自定义全局设置 === record.globalSettings &&
    world.所有地牢层 === record.layers &&
    getWorldFloorEpoch(runtime) === record.epoch &&
    (!verifyInputs || record.prefix.inputsCurrent()) &&
    sameArray(record.directory.list(), record.actors) &&
    record.bodies.every(
      (body) =>
        isWorldActor(runtime, body.actor) &&
        body.actor.attributes === body.attributes &&
        bodyRoots.every((key) => body.actor[key] === body.roots[key]) &&
        keptScalars.every((key) => body.actor[key] === body.scalars[key]) &&
        body.actor.deathCount === body.currentDeaths &&
        (!record.newRun || body.actor.lastDeath === null) &&
        body.actor.activePets === body.pets &&
        body.actor.summons === body.summons &&
        body.actor.visitedRooms === body.visited &&
        body.actor.revealedCells === body.revealed,
    )
  );
}

function writablePoint(point) {
  if (!point || Object.getPrototypeOf(point) !== Object.prototype) return false;
  return ['x', 'y'].every((key) => {
    const field = Object.getOwnPropertyDescriptor(point, key);
    return field && Object.hasOwn(field, 'value') && field.writable && Number.isSafeInteger(field.value);
  });
}

function check(record) {
  if (!current(record)) throw fail('TEAM_RESTART_LIFETIME_CHANGED');
}

/** Admit real discarded floor sources, not merely an empty replacement array.
 * Known inventory/ground aliases and actor-owned deployment without a proven
 * restart lease are rejected before any cleanup can hide them. */
function inspectDiscardedWorld(record) {
  const { runtime, world, actors, layers } = record,
    Item = runtime.types.物品,
    Monster = runtime.types.怪物,
    Cell = runtime.types.单元格,
    Portal = runtime.types.沉浸式传送门;
  if (
    !nativeMap(layers) ||
    layers.size > 256 ||
    typeof Item !== 'function' ||
    typeof Monster !== 'function' ||
    typeof Cell !== 'function' ||
    !dataList(world.所有怪物) ||
    !dataList(world.所有计时器) ||
    !dataList(world.所有传送门)
  )
    throw fail('TEAM_RESTART_UNSUPPORTED_WORLD_SOURCE');
  const claimed = new Set(
      actors.flatMap((actor) => [
        ...actor.inventory.values(),
        ...actor.equipment.values(),
        ...actor.activePets,
      ]),
    ),
    items = new Set(),
    seenMinions = new Set(),
    grids = [world.地牢],
    timerLists = [world.所有计时器],
    cached = [...mapEntries.call(layers)];
  for (const [floor, data] of cached) {
    if (!Number.isSafeInteger(floor) || floor < 0 || !data || typeof data !== 'object')
      throw fail('TEAM_RESTART_UNSUPPORTED_CACHED_FLOOR');
    const dungeon = Object.getOwnPropertyDescriptor(data, '地牢数组'),
      timers = Object.getOwnPropertyDescriptor(data, '所有计时器');
    if (!dungeon || !Object.hasOwn(dungeon, 'value') || (timers && !Object.hasOwn(timers, 'value')))
      throw fail('TEAM_RESTART_UNSUPPORTED_CACHED_FLOOR');
    grids.push(dungeon.value);
    if (timers?.value !== undefined) timerLists.push(timers.value);
  }
  let budget = 4 * 1024 * 1024;
  for (const dungeon of new Set(grids)) {
    const size = dungeon?.length;
    if (!dataList(dungeon) || !Number.isSafeInteger(size) || size < 1 || size > 512)
      throw fail('TEAM_RESTART_UNSUPPORTED_CACHED_FLOOR');
    for (const row of dungeon) {
      if (!dataList(row) || row.length !== size) throw fail('TEAM_RESTART_UNSUPPORTED_CACHED_FLOOR');
      for (const cell of row) {
        if (--budget < 0) throw fail('TEAM_RESTART_WORLD_SOURCE_LIMIT');
        if (!(cell instanceof Cell)) throw fail('TEAM_RESTART_UNSUPPORTED_CELL');
        const item = ownData(cell, '关联物品');
        const monster = ownData(cell, '关联怪物');
        if (monster) {
          const minion = getSkeletonMinion(runtime, monster),
            owner = getItemOwner(monster);
          if (minion) {
            if (
              dungeon !== world.地牢 ||
              seenMinions.has(monster) ||
              !actors.some((actor) => actor.summons.includes(monster)) ||
              dungeon[ownData(monster, 'y')]?.[ownData(monster, 'x')] !== cell
            )
              throw fail('TEAM_RESTART_UNSUPPORTED_SUMMON_SOURCE');
            seenMinions.add(monster);
          }
          if (owner && (!actors.includes(owner) || !claimed.has(monster)))
            throw fail('TEAM_RESTART_UNSUPPORTED_DEPLOYED_SOURCE');
          if (owner && actors.some((actor) => actor.inventory.get(ownData(monster, '唯一标识')) === monster))
            throw fail('TEAM_RESTART_INVENTORY_GROUND_ALIAS');
        }
        if (!item) continue;
        if (
          getNativeSeedPlant(runtime, item) ||
          getChargedWandPlant(runtime, item) ||
          getConsumableWorldEffect(runtime, item)
        )
          throw fail('TEAM_RESTART_UNSUPPORTED_DEPLOYED_SOURCE');
        const owner = getItemOwner(item);
        if (owner && (!actors.includes(owner) || !claimed.has(item)))
          throw fail('TEAM_RESTART_UNSUPPORTED_DEPLOYED_SOURCE');
        if (actors.some((actor) => actor.inventory.get(ownData(item, '唯一标识')) === item))
          throw fail('TEAM_RESTART_INVENTORY_GROUND_ALIAS');
        items.add(item);
      }
    }
  }
  for (const monster of world.所有怪物) {
    if (
      !(monster instanceof Monster) ||
      !Number.isSafeInteger(ownData(monster, 'x')) ||
      !Number.isSafeInteger(ownData(monster, 'y')) ||
      !pointInside(monster, world.地牢大小) ||
      world.地牢[monster.y]?.[monster.x]?.关联怪物 !== monster
    )
      throw fail('TEAM_RESTART_UNSUPPORTED_MONSTER_SOURCE');
    const minion = getSkeletonMinion(runtime, monster);
    if (minion && !actors.some((actor) => actor.summons.includes(monster)))
      throw fail('TEAM_RESTART_UNSUPPORTED_SUMMON_SOURCE');
  }
  for (const timers of timerLists) {
    if (!dataList(timers)) throw fail('TEAM_RESTART_UNSUPPORTED_TIMER_SOURCE');
    for (const timer of timers) {
      if (!(timer instanceof Item) || (!items.has(timer) && !claimed.has(timer)))
        throw fail('TEAM_RESTART_UNSUPPORTED_TIMER_SOURCE');
      const owner = getItemOwner(timer);
      if (
        getNativeSeedPlant(runtime, timer) ||
        getChargedWandPlant(runtime, timer) ||
        getConsumableWorldEffect(runtime, timer)
      )
        throw fail('TEAM_RESTART_UNSUPPORTED_DEPLOYED_SOURCE');
      if (owner && (!actors.includes(owner) || !claimed.has(timer)))
        throw fail('TEAM_RESTART_UNSUPPORTED_DEPLOYED_SOURCE');
    }
  }
  // The legacy false branch left this cross-floor index pointing at discarded
  // cells. Clear only entries proven to be real unowned portals in those floors.
  for (const portal of world.所有传送门)
    if (
      typeof Portal !== 'function' ||
      Object.getPrototypeOf(portal) !== Portal.prototype ||
      getItemOwner(portal) !== undefined ||
      !items.has(portal) ||
      !Number.isSafeInteger(ownData(portal, 'x')) ||
      !Number.isSafeInteger(ownData(portal, 'y')) ||
      !grids.some((dungeon) => dungeon[portal.y]?.[portal.x]?.关联物品 === portal)
    )
      throw fail('TEAM_RESTART_UNSUPPORTED_PORTAL_SOURCE');
  if (new Set(world.所有传送门).size !== world.所有传送门.length)
    throw fail('TEAM_RESTART_UNSUPPORTED_PORTAL_SOURCE');
  return { cached, portals: [...world.所有传送门] };
}

/** One host/body cohort, with no cleanup, registration, events or RNG draws. */
export function prepareWorldTeamRestart(runtime, actors, { isDowned, current: hostCurrent } = {}) {
  if (!runtime || typeof runtime !== 'object') return null;
  try {
    const host = runtime.nativeHost;
    if (
      !host ||
      executing.has(runtime) ||
      typeof hostCurrent !== 'function' ||
      typeof isDowned !== 'function' ||
      !Array.isArray(actors) ||
      !actors.length ||
      actors.length > 64 ||
      new Set(actors).size !== actors.length ||
      actors.some((actor) => !isWorldActor(runtime, actor))
    )
      return reject(runtime, 'TEAM_RESTART_INVALID_AUTHORITY');
    const policy = runtime.state.game;
    if (policy.自定义游戏设置?.极限模式) return reject(runtime, 'TEAM_RESTART_HARDCORE');
    if (
      policy.是否是自定义关卡 === true ||
      policy.是否为教程层 === true ||
      ['编辑器游玩', '地图编辑器', '胜利', '图鉴选择', '图鉴'].includes(policy.游戏状态)
    )
      return reject(runtime, 'TEAM_RESTART_RESTRICTED_RUN');
    const startedAt = policy.游戏开始时间,
      serverNow = runtimeDateNow(runtime);
    if (
      !Number.isSafeInteger(startedAt) ||
      startedAt < 0 ||
      !Number.isSafeInteger(serverNow) ||
      serverNow < 0 ||
      !Number.isSafeInteger(Math.max(startedAt + 1, serverNow))
    )
      return reject(runtime, 'TEAM_RESTART_INVALID_START_TIME');
    if (!canResetWorldTeamFloorRun(runtime, host) || !canResetWorldUpgradeRun(runtime, host))
      return reject(runtime, 'TEAM_RESTART_RUN_SCOPE_BUSY');
    if (!canGenerateWorldDungeon(runtime, actors[0], 0, getWorldDungeonGenerationMode(runtime)))
      return reject(runtime, 'TEAM_RESTART_UNSUPPORTED_GENERATOR');
    if (
      actors.some(
        (actor) =>
          !writablePoint(actor.position) ||
          !writablePoint(actor.spawnPosition) ||
          !Number.isSafeInteger(actor.totalTurns) ||
          actor.totalTurns < 0 ||
          !Number.isFinite(actor.totalDamageTaken) ||
          actor.totalDamageTaken < 0 ||
          !actor.attributes ||
          Object.getPrototypeOf(actor.attributes) !== Object.prototype ||
          Object.values(Object.getOwnPropertyDescriptors(actor.attributes)).some(
            (field) => !Object.hasOwn(field, 'value'),
          ) ||
          !['statuses', 'activePets', 'summons'].every((key) => dataList(actor[key])) ||
          ![actor.inventory, actor.equipment, actor.petStatuses].every(nativeMap) ||
          ![actor.visitedRooms, actor.revealedCells, actor.activeScrolls].every(
            (set) =>
              set instanceof Set &&
              Object.getPrototypeOf(set) === Set.prototype &&
              Reflect.ownKeys(set).length === 0,
          ),
      )
    )
      return reject(runtime, 'TEAM_RESTART_UNSUPPORTED_BODY');
    if (typeof runtime.rules.turns.处理玩家着陆效果 !== 'function')
      return reject(runtime, 'TEAM_RESTART_MISSING_LANDING');
    const world = runtime.state.world,
      game = runtime.state.game,
      discarded = inspectDiscardedWorld({ runtime, world, actors, layers: world.所有地牢层 });
    const prefix = captureWorldTeamRestartRecovery(runtime, actors, { isDowned, current: hostCurrent });
    const record = {
      runtime,
      state: runtime.state,
      world,
      game,
      host,
      directory: runtime.players,
      types: runtime.types,
      data: runtime.data,
      rules: runtime.rules,
      platform: runtime.platform,
      settings: game.自定义游戏设置,
      globalSettings: game.自定义全局设置,
      gamePhase: game.游戏状态,
      layers: world.所有地牢层,
      floor: world.当前层数,
      dungeon: world.地牢,
      epoch: getWorldFloorEpoch(runtime),
      actors: [...actors],
      bodies: actors.map((actor) => ({
        actor,
        attributes: actor.attributes,
        roots: Object.fromEntries(bodyRoots.map((key) => [key, actor[key]])),
        scalars: Object.fromEntries(keptScalars.map((key) => [key, actor[key]])),
        pets: actor.activePets,
        summons: actor.summons,
        visited: actor.visitedRooms,
        revealed: actor.revealedCells,
        recordDeath: actor.attributes.当前生命值 <= 0,
        deaths: actor.deathCount,
        currentDeaths: actor.deathCount,
      })),
      prefix,
      current: hostCurrent,
      isDowned,
      consumed: false,
      committing: false,
      newRun: false,
    };
    record.discarded = discarded;
    if (!current(record) || !prefix.current()) return reject(runtime, 'TEAM_RESTART_STALE_PLAN');
    const token = Object.freeze({});
    plans.set(token, record);
    failures.delete(runtime);
    return token;
  } catch (error) {
    const code = error?.code ?? 'TEAM_RESTART_UNSUPPORTED_SOURCE';
    return reject(runtime, code.replace('TEAM_RESPAWN_', 'TEAM_RESTART_'));
  }
}

/** A generation/landing failure after the first write escapes to the caller's
 * terminal room handler. There is no replacement Host or fabricated rollback. */
export async function commitWorldTeamRestart(runtime, token) {
  const record = token && plans.get(token);
  if (!record || record.runtime !== runtime || record.consumed || executing.has(runtime))
    return { respawned: false, restarted: false, committed: false, code: 'TEAM_RESTART_INVALID_PLAN' };
  record.consumed = true;
  plans.delete(token);
  if (
    !current(record) ||
    !record.prefix.current() ||
    record.actors.some((actor) => record.isDowned(actor) !== true) ||
    record.world.地牢 !== record.dungeon ||
    record.world.当前层数 !== record.floor ||
    !canResetWorldTeamFloorRun(runtime, record.host) ||
    !canResetWorldUpgradeRun(runtime, record.host) ||
    !canGenerateWorldDungeon(runtime, record.actors[0], 0, getWorldDungeonGenerationMode(runtime))
  )
    return { respawned: false, restarted: false, committed: false, code: 'TEAM_RESTART_STALE_PLAN' };
  let source;
  try {
    source = inspectDiscardedWorld(record);
    if (
      !sameArray(source.portals, record.discarded.portals) ||
      source.cached.length !== record.discarded.cached.length ||
      source.cached.some(
        ([floor, data], index) =>
          floor !== record.discarded.cached[index][0] || data !== record.discarded.cached[index][1],
      )
    )
      return { respawned: false, restarted: false, committed: false, code: 'TEAM_RESTART_STALE_PLAN' };
  } catch (error) {
    return {
      respawned: false, restarted: false, committed: false,
      code: error?.code ?? 'TEAM_RESTART_UNSUPPORTED_SOURCE',
    };
  }
  const previousStart = record.game.游戏开始时间,
    serverNow = runtimeDateNow(runtime),
    nextStart = Math.max(previousStart + 1, serverNow);
  if (
    !Number.isSafeInteger(previousStart) ||
    previousStart < 0 ||
    !Number.isSafeInteger(serverNow) ||
    serverNow < 0 ||
    !Number.isSafeInteger(nextStart)
  )
    return { respawned: false, restarted: false, committed: false, code: 'TEAM_RESTART_INVALID_START_TIME' };
  executing.add(runtime);
  record.committing = true;
  try {
    const prefix = record.prefix.commitPrefix();
    record.epoch = prefix.epoch;
    for (const body of record.bodies) {
      const rebuilt = prefix.bodies.find((entry) => entry.actor === body.actor),
        deaths = body.deaths + (body.recordDeath ? 1 : 0);
      if (!rebuilt || body.actor.deathCount !== deaths) throw fail('TEAM_RESTART_REBUILD_FAILED');
      body.attributes = rebuilt.attributes;
      body.currentDeaths = deaths;
    }
    check(record);
    const ports = new Map(
        record.actors.map((actor) => [
          actor,
          createWorldTeamFloorPorts(runtime, actor, () =>
            record.committing ? current(record, false) : bindingCurrent(record),
          ),
        ]),
      ),
      leader = record.actors[0],
      leaderPorts = ports.get(leader),
      carried = new Map();
    for (const actor of record.actors) {
      check(record);
      carried.set(actor, ports.get(actor).mercenary.owned.detach());
    }
    if (!resetWorldTeamFloorRun(runtime, record.host) || !resetWorldUpgradeRun(runtime, record.host))
      throw fail('TEAM_RESTART_RUN_SCOPE_CHANGED');
    for (const body of record.bodies) {
      body.actor.lastDeath = null;
      mapClear.call(body.actor.inventory);
      mapClear.call(body.actor.equipment);
      body.actor.teleportPoints = [];
    }
    record.newRun = true;
    // The prefix already rebuilt the retained initial attributes (including profession
    // bonuses). Only the discarded starter is renewed, once under this native restart lease.
    for (const body of record.bodies)
      grantWorldActorProfessionStartingItem(runtime, body.actor, token, () => current(record, false));
    mapClear.call(record.layers);
    for (const body of record.bodies) {
      setClear.call(body.actor.visitedRooms);
      body.actor.visitedRooms = new Set();
      body.visited = body.actor.visitedRooms;
      body.actor.position.x = body.actor.spawnPosition.x;
      body.actor.position.y = body.actor.spawnPosition.y;
      body.actor.summons = [];
      body.summons = body.actor.summons;
      body.actor.revealedCells = new Set();
      body.revealed = body.actor.revealedCells;
    }
    const world = record.world;
    world.地牢 = [];
    world.房间列表 = [];
    world.所有计时器 = [];
    world.所有传送门 = [];
    // All managed following units were detached under intact old roots already;
    // the original complete-respawn departure now sees no legacy summon.
    departCurrentFloor(leaderPorts, 0, true, false);
    record.bodies.find((body) => body.actor === leader).summons = leader.summons;
    prepareOrdinaryFloor(leaderPorts);
    for (const body of record.bodies) {
      if (body.actor !== leader) {
        body.actor.activePets = [];
        if (body.attributes.初始能量加成 > 0)
          body.attributes.当前能量值 = Math.min(
            100,
            body.attributes.当前能量值 +
              (body.attributes.初始能量加成 / record.globalSettings.初始能量值) * 100,
          );
      }
      body.pets = body.actor.activePets;
    }
    check(record);
    await Reflect.apply(leaderPorts.effects.getGenerateDungeon(leader), undefined, []);
    check(record);
    finishOrdinaryFloor(leaderPorts);
    if (world.当前层数 !== 0 || world.地牢 === record.dungeon || getWorldFloorEpoch(runtime) !== prefix.epoch)
      throw fail('TEAM_RESTART_GENERATION_FAILED');
    const positions = planTeamFloorArrival(runtime, record.actors, leader.spawnPosition);
    if (!positions) throw fail('TEAM_RESTART_NO_TEAM_SPAWN');
    const spawn = { ...leader.spawnPosition };
    const initialRoom = world.房间地图[spawn.y]?.[spawn.x];
    if (Number.isSafeInteger(initialRoom) && initialRoom !== -1 && leader.visitedRooms.has(initialRoom)) {
      // The original standard/maze generator marks its initial room before
      // landing. Give each real body that same initial visit, not its fallback
      // landing room; overflow into another room still receives the original reward.
      for (const body of record.bodies) body.actor.visitedRooms.add(initialRoom);
    }
    for (const body of record.bodies) {
      Object.assign(body.actor.position, positions.get(body.actor));
      Object.assign(body.actor.spawnPosition, spawn);
    }
    check(record);
    markLocalIlluminationStale(runtime);
    runtime.events?.emit?.('team:arrived', {
      floor: 0,
      players: record.actors.map((actor) => ({ id: actor.id, ...actor.position })),
    });
    for (const actor of record.actors) {
      check(record);
      const { x, y } = actor.position;
      // The absent identity follows the shared new run but cannot pick up, trigger a forced
      // conversation or acquire a hidden landing lock while its transport is still away.
      if (isWorldActorPresent(runtime, actor))
        runtime.rules.turns.处理玩家着陆效果.call(undefined, x, y, x, y, actor);
      const body = record.bodies.find((entry) => entry.actor === actor);
      for (const key of ['totalTurns', 'totalDamageTaken']) {
        const value = actor[key];
        if (
          !Number.isFinite(value) ||
          value < body.scalars[key] ||
          (key === 'totalTurns' && !Number.isSafeInteger(value))
        )
          throw fail('TEAM_RESTART_LANDING_COUNTER_REGRESSION');
        body.scalars[key] = value;
      }
      check(record);
      ports.get(actor).mercenary.owned.schedule(carried.get(actor));
    }
    check(record);
    // Publish the existing run identity only after generation/landing have succeeded. This
    // also isolates a living away player's old-floor cache without inventing a death for it.
    record.game.游戏开始时间 = nextStart;
    return {
      respawned: true,
      restarted: true,
      floor: 0,
      actorIds: record.actors.map((actor) => actor.id),
      positions: record.actors.map((actor) => ({ id: actor.id, ...actor.position })),
    };
  } finally {
    record.committing = false;
    record.prefix.release();
    executing.delete(runtime);
  }
}
