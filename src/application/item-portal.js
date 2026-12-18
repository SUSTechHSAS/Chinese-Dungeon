import { enterPortal } from '../features/items/portal.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { failWorldActorRoomChallenge } from './room-challenges.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { getItemOwner } from '../features/items/ownership.js';
import { hasWorldTeamRecovery, isWorldTeamRecoveryBusy } from './world-team-recovery.js';
import { hasWorldTeamFloorReward, isWorldTeamFloorBusy } from './world-team-floor-transition.js';
import { hasWorldUpgradePhase, isWorldUpgradeBusy } from './world-actor-upgrade.js';
import { isWorldTradeBusy, hasWorldActorTrade } from './world-party-trade.js';
import { isWorldDialogueBusy, hasWorldActorDialogue } from './world-actor-dialogue.js';
import { isWorldAltarBusy, hasWorldActorAltar } from './world-actor-altars.js';
import { isWorldShrineBusy, hasWorldActorShrine } from './world-actor-shrine.js';
import { isWorldCleansingBusy, hasWorldActorCleansing } from './world-actor-cleansing-stone.js';
import { isWorldSwitchBusy } from './world-actor-switches.js';
import { isWorldObstacleBusy, hasActorObstaclePlacement } from './world-actor-obstacles.js';
import { isWorldBombBusy } from './world-actor-bombs.js';
import { isWorldConsumableBusy } from './world-actor-consumables.js';
import { isWorldSeedBusy } from './world-actor-seeds.js';
import { isWorldActorFusionBusy } from './world-actor-fusion.js';
import { isWorldActorShopBusy } from './world-actor-shop.js';
import { isWorldActorRepairBusy } from './world-actor-repair.js';
import { isWorldActorWishBusy } from './world-actor-wishing-well.js';

const portsByRuntime = new WeakMap();
const nativeJobs = new WeakMap();
const nativeWatches = new WeakMap();
const nativeDisposalHooks = new WeakSet();

function canAct(runtime, actor) {
  return (
    actor.attributes.允许移动 === 0 &&
    !hasWorldTeamRecovery(runtime) &&
    !isWorldTeamRecoveryBusy(runtime) &&
    !isWorldTeamFloorBusy(runtime) &&
    !hasWorldTeamFloorReward(runtime) &&
    !hasWorldUpgradePhase(runtime) &&
    !isWorldTradeBusy(runtime) &&
    !hasWorldActorTrade(runtime, actor) &&
    !isWorldDialogueBusy(runtime) &&
    !hasWorldActorDialogue(runtime, actor) &&
    !isWorldAltarBusy(runtime) &&
    !hasWorldActorAltar(runtime, actor) &&
    !isWorldShrineBusy(runtime) &&
    !hasWorldActorShrine(runtime, actor) &&
    !isWorldCleansingBusy(runtime) &&
    !hasWorldActorCleansing(runtime, actor) &&
    !isWorldSwitchBusy(runtime) &&
    !isWorldObstacleBusy(runtime) &&
    !hasActorObstaclePlacement(runtime, actor) &&
    !isWorldBombBusy(runtime) &&
    !isWorldConsumableBusy(runtime) &&
    !isWorldSeedBusy(runtime) &&
    !isWorldActorFusionBusy(runtime, actor) &&
    !isWorldActorShopBusy(runtime, actor) &&
    !isWorldActorRepairBusy(runtime, actor) &&
    !isWorldActorWishBusy(runtime, actor) &&
    !isWorldUpgradeBusy(runtime, actor)
  );
}

/** Saved destinations share the real native portal workflow's interaction/resource guards. */
export function canWorldActorTeleport(runtime, actor) {
  return (
    isWorldActor(runtime, actor) &&
    actor.attributes.当前生命值 > 0 &&
    canAct(runtime, actor) &&
    !actor.isGrappling &&
    !actor.isTeleporting &&
    !actor.isPlacingObstacle &&
    !actor.itemTargetHandler
  );
}

function watchPortals(runtime) {
  if (nativeWatches.has(runtime)) return;
  const offRemove = runtime.players.onRemove((body) => cancelWorldActorPortal(runtime, body)),
    offDown = runtime.events?.on?.('actor:down', ({ id }) => {
      if (runtime.players.has(id)) cancelWorldActorPortal(runtime, runtime.players.require(id));
    }),
    offFloor = runtime.events?.on?.('team:arrived', () => cancelWorldPortals(runtime));
  nativeWatches.set(runtime, () => {
    offRemove();
    offDown?.();
    offFloor?.();
  });
  if (!nativeDisposalHooks.has(runtime)) {
    nativeDisposalHooks.add(runtime);
    runtime.onDispose(() => {
      cancelWorldPortals(runtime);
      nativeDisposalHooks.delete(runtime);
    });
  }
}

export function isWorldPortalBusy(runtime) {
  return (nativeJobs.get(runtime)?.size ?? 0) > 0;
}
export function cancelWorldActorPortal(runtime, actor) {
  const jobs = nativeJobs.get(runtime),
    job = jobs?.get(actor);
  if (!job) return false;
  jobs.delete(actor);
  if (job.timer !== null) job.platform.clearTimeout(job.timer);
  job.timer = null;
  return true;
}
export function cancelWorldPortals(runtime) {
  const jobs = nativeJobs.get(runtime);
  if (jobs) for (const actor of [...jobs.keys()]) cancelWorldActorPortal(runtime, actor);
  nativeJobs.delete(runtime);
  const stop = nativeWatches.get(runtime);
  nativeWatches.delete(runtime);
  stop?.();
  return Boolean(jobs || stop);
}

/** Ground portals are shared sources, not inventory-owned or observer-player operations. */
export function interactWorldPortal(runtime, actor, portal) {
  const host = runtime.nativeHost,
    world = runtime.state.world,
    Type = runtime.types.传送门;
  if (
    runtime.disposed ||
    runtime.players?.localIsObserver !== true ||
    !host ||
    host.closed ||
    runtime.state.network?.联机模式 ||
    !isWorldActor(runtime, actor) ||
    actor.attributes.当前生命值 <= 0 ||
    !canAct(runtime, actor) ||
    typeof Type !== 'function' ||
    Object.getPrototypeOf(portal ?? {}) !== Type.prototype ||
    portal.当被收集 !== Type.prototype.当被收集 ||
    getItemOwner(portal) !== undefined ||
    world.地牢[portal.y]?.[portal.x]?.关联物品 !== portal ||
    Math.abs(actor.position.x - portal.x) + Math.abs(actor.position.y - portal.y) > 1
  )
    return { used: false, code: 'INVALID_PORTAL_SOURCE' };
  let jobs = nativeJobs.get(runtime);
  if (jobs?.has(actor)) return { used: false, code: 'PORTAL_PENDING' };
  const data = portal.自定义数据,
    size = world.地牢大小;
  if (
    Object.getPrototypeOf(data ?? {}) !== Map.prototype ||
    Reflect.ownKeys(data).length ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 512
  )
    return { used: false, code: 'INVALID_PORTAL_DATA' };
  const random = data.get('是否随机'),
    targetX = data.get('目标X'),
    targetY = data.get('目标Y');
  if (
    typeof random !== 'boolean' ||
    (!random &&
      (!Number.isSafeInteger(targetX) ||
        !Number.isSafeInteger(targetY) ||
        targetX < 0 ||
        targetY < 0 ||
        targetX >= size ||
        targetY >= size))
  )
    return { used: false, code: 'INVALID_PORTAL_TARGET' };
  const uid = portal.唯一标识,
    method = Type.prototype.当被收集;
  if (typeof uid !== 'symbol' || typeof runtime.state.game.prng !== 'function')
    return { used: false, code: 'INVALID_PORTAL_DATA' };
  if (!jobs) {
    jobs = new Map();
    nativeJobs.set(runtime, jobs);
  }
  watchPortals(runtime);
  const state = runtime.state,
    game = state.game,
    dungeon = world.地牢,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    directory = runtime.players,
    types = runtime.types,
    rules = runtime.rules,
    platform = runtime.platform,
    attributes = actor.attributes,
    position = actor.position,
    rooms = world.房间列表,
    roomMap = world.房间地图,
    randomSource = game.prng,
    x = portal.x,
    y = portal.y,
    job = { timer: null, platform };
  const current = () =>
    !runtime.disposed &&
    runtime.nativeHost === host &&
    !host.closed &&
    runtime.state === state &&
    state.world === world &&
    state.game === game &&
    runtime.players === directory &&
    runtime.types === types &&
    runtime.rules === rules &&
    runtime.platform === platform &&
    !state.network?.联机模式 &&
    directory.localIsObserver === true &&
    world.地牢 === dungeon &&
    world.房间列表 === rooms &&
    world.房间地图 === roomMap &&
    world.地牢大小 === size &&
    game.prng === randomSource &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === epoch &&
    types.传送门 === Type &&
    isWorldActor(runtime, actor) &&
    actor.attributes === attributes &&
    actor.position === position &&
    attributes.当前生命值 > 0 &&
    portal.x === x &&
    portal.y === y &&
    portal.唯一标识 === uid &&
    Object.getPrototypeOf(portal) === Type.prototype &&
    portal.当被收集 === method &&
    Type.prototype.当被收集 === method &&
    getItemOwner(portal) === undefined &&
    dungeon[y]?.[x]?.关联物品 === portal &&
    portal.自定义数据 === data &&
    Object.getPrototypeOf(data) === Map.prototype &&
    Reflect.ownKeys(data).length === 0 &&
    data.get('是否随机') === random &&
    data.get('目标X') === targetX &&
    data.get('目标Y') === targetY &&
    nativeJobs.get(runtime) === jobs &&
    jobs.get(actor) === job;
  const available = (px, py) => {
    if (
      !current() ||
      !Number.isSafeInteger(px) ||
      !Number.isSafeInteger(py) ||
      px < 0 ||
      py < 0 ||
      px >= size ||
      py >= size ||
      directory.list().some((body) => body !== actor && isWorldActorPresent(runtime, body) &&
        body.position.x === px && body.position.y === py)
    )
      return false;
    return Reflect.apply(rules.placement.位置是否可用, undefined, [px, py, false]) === true && current();
  };
  jobs.set(actor, job);
  let scheduled = false;
  const ports = {
    world: {
      dungeonSize: size,
      roomMap,
      rooms,
      get survivalChallenge() {
        return game.生存挑战激活;
      },
    },
    placement: { isAvailable: available },
    game: { random: () => (current() ? Reflect.apply(randomSource, undefined, []) : 0) },
    effects: {
      notify: (content, type) => {
        if (current()) runtime.events?.emit?.('actor:notification', { id: actor.id, content, type });
      },
      failChallenge: (room) => {
        if (current()) return failWorldActorRoomChallenge(runtime, actor, room, current);
      },
      handleLanding: (...args) => {
        if (current()) return Reflect.apply(rules.turns.处理玩家着陆效果, undefined, args);
      },
      updateViewport: () => undefined,
    },
    beforeTeleport: (selected, px, py) =>
      selected === actor && current() && !game.生存挑战激活 && canAct(runtime, actor) && available(px, py),
    platform: {
      setTimeout: (callback, delay) => {
        if (!current()) return null;
        job.timer = platform.setTimeout(() => {
          try {
            if (current()) callback();
          } finally {
            if (jobs.get(actor) === job) jobs.delete(actor);
          }
        }, delay);
        scheduled = true;
        return job.timer;
      },
    },
  };
  try {
    enterPortal(actor, portal, '玩家', ports);
  } finally {
    if (!scheduled && jobs.get(actor) === job) jobs.delete(actor);
  }
  return { used: scheduled, ...(scheduled ? { pending: true } : { code: 'PORTAL_UNAVAILABLE' }) };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    const ports = {
      world: {
        get dungeonSize() {
          return runtime.state.world.地牢大小;
        },
        get roomMap() {
          return runtime.state.world.房间地图;
        },
        get rooms() {
          return runtime.state.world.房间列表;
        },
        get survivalChallenge() {
          return runtime.state.game.生存挑战激活;
        },
      },
      placement: {
        get isAvailable() {
          return runtime.rules.placement.位置是否可用;
        },
      },
      beforeTeleport: (_actor, x, y) =>
        Reflect.apply(runtime.rules.placement.位置是否可用, undefined, [x, y, false]) === true,
      game: {
        get random() {
          return runtime.state.game.prng;
        },
      },
      effects: {
        get notify() {
          return runtime.rules.notifications.显示通知;
        },
        get failChallenge() {
          return runtime.rules.challenges.处理挑战失败;
        },
        get handleLanding() {
          return runtime.rules.turns.处理玩家着陆效果;
        },
        get updateViewport() {
          return runtime.rules.camera.更新视口;
        },
      },
      platform: {
        setTimeout(callback, delay) {
          const { player, world, game } = runtime.state;
          const dungeon = world.地牢, floor = world.当前层数;
          const actor = getLocalActor(runtime);
          return runtime.platform.setTimeout.call(undefined, () => {
            if (runtime.disposed || runtime.state.player !== player || runtime.state.world !== world ||
                runtime.state.game !== game || world.地牢 !== dungeon || world.当前层数 !== floor ||
                getLocalActor(runtime) !== actor || actor.attributes?.当前生命值 <= 0 ||
                runtime.state.network?.联机模式) return;
            callback();
          }, delay);
        },
      },
    };
    portsByRuntime.set(runtime, ports);
  }
  return portsByRuntime.get(runtime);
}

/** Bind the portal rule to this runtime's local actor; this adapter installs no foreign provider. */
export function collectPortalForRuntime(runtime, portal, entering, actor) {
  if (entering !== '玩家') return false;
  if (isWorldActor(runtime, actor)) {
    interactWorldPortal(runtime, actor, portal);
    return false;
  }
  if (runtime.players?.localIsObserver === true) return false;
  // An inert native-client copy must never run legacy teleport callbacks locally.
  if (runtime.state.network?.联机模式 && runtime.session?.protocol?.enabled) return false;
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Portal collection requires this runtime local actor');
  return enterPortal(actor, portal, entering, getPorts(runtime));
}
