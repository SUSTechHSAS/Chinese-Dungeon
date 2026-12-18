import {
  inspectTeleportMenuAccess,
  saveTeleportPoint,
  deleteTeleportPoint,
} from '../features/teleport/points.js';
import { isTeleportPointAction, isTeleportPointList } from '../features/network/teleport-state.js';
import { isWorldActor } from './actor-rules.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { canWorldActorTeleport } from './item-portal.js';
import { requestWorldTeamTeleport, settleWorldTeamFloor } from './world-team-floor-transition.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { hasWorldEnding, isWorldEndingExecutionBusy } from './world-final-ending.js';
import { markLocalIlluminationStale } from './lighting.js';
import { runtimeDateNow } from './runtime-clock.js';
import { initializeWorldActorBirthExploration as revealTeleportDestination } from './world-actor-birth-exploration.js';
import { failWorldActorRoomChallenge } from './room-challenges.js';

const failure = (code) => ({ ok: false, used: false, code });
const jobs = new WeakMap(),
  receipts = new WeakMap(),
  sequences = new WeakMap(),
  watches = new WeakMap();

export function isWorldTeleportPointBusy(runtime) {
  return (jobs.get(runtime)?.size ?? 0) > 0;
}

export function captureWorldTeleportState(runtime, actor) {
  const receipt = receipts.get(runtime)?.get(actor);
  return receipt?.floor === runtime.state.world.当前层数 ? { ...receipt } : null;
}

function recordReceipt(runtime, job, phase) {
  if (!receipts.has(runtime)) receipts.set(runtime, new WeakMap());
  const position = job.actor.position;
  receipts.get(runtime).set(job.actor, {
    version: 1,
    actorId: job.actor.id,
    sequence: job.sequence,
    actionSeq: job.actionSeq,
    pointId: job.destination.id,
    phase,
    floor: runtime.state.world.当前层数,
    x: position.x,
    y: position.y,
  });
}

export function cancelWorldActorTeleportPoint(runtime, actor) {
  const pending = jobs.get(runtime),
    job = pending?.get(actor);
  if (!job) return false;
  pending.delete(actor);
  job.active = false;
  if (job.timer !== null) job.platform.clearTimeout.call(undefined, job.timer);
  job.timer = null;
  if (isWorldActor(runtime, actor) && runtime.nativeHost === job.scope.host && !runtime.disposed)
    recordReceipt(runtime, job, 'cancelled');
  return true;
}

export function cancelWorldTeleportPoints(runtime) {
  const pending = jobs.get(runtime);
  if (pending) for (const actor of [...pending.keys()]) cancelWorldActorTeleportPoint(runtime, actor);
  jobs.delete(runtime);
  receipts.delete(runtime);
  watches.get(runtime)?.();
  watches.delete(runtime);
}

function watch(runtime) {
  if (watches.has(runtime)) return;
  const off = [
    runtime.players.onRemove((actor) => cancelWorldActorTeleportPoint(runtime, actor)),
    runtime.events?.on?.('actor:down', ({ id }) => {
      if (runtime.players.has(id)) cancelWorldActorTeleportPoint(runtime, runtime.players.require(id));
    }),
    runtime.events?.on?.('team:arrived', () => {
      for (const [actor, job] of jobs.get(runtime) ?? [])
        if (!job.committing) cancelWorldActorTeleportPoint(runtime, actor);
      receipts.set(runtime, new WeakMap());
    }),
  ];
  watches.set(runtime, () => {
    for (const stop of off) stop?.();
  });
  runtime.onDispose?.(() => cancelWorldTeleportPoints(runtime));
}

function scopeFor(runtime, actor) {
  const host = runtime.nativeHost,
    state = runtime.state,
    world = state.world,
    game = state.game;
  const directory = runtime.players,
    attributes = actor.attributes,
    position = actor.position,
    points = actor.teleportPoints,
    epoch = getWorldFloorEpoch(runtime),
    dungeon = world.地牢,
    floor = world.当前层数,
    types = runtime.types,
    settings = game.自定义游戏设置,
    globalSettings = game.自定义全局设置,
    random = game.prng,
    platform = runtime.platform,
    rules = runtime.rules;
  const current = () =>
    !runtime.disposed &&
    host &&
    !host.closed &&
    runtime.nativeHost === host &&
    runtime.state === state &&
    state.world === world &&
    state.game === game &&
    !state.network?.联机模式 &&
    runtime.players === directory &&
    runtime.types === types &&
    isWorldActor(runtime, actor) &&
    runtime.platform === platform &&
    runtime.rules === rules &&
    actor.attributes === attributes &&
    actor.position === position &&
    actor.teleportPoints === points &&
    game.自定义游戏设置 === settings &&
    game.自定义全局设置 === globalSettings &&
    game.prng === random &&
    game.游戏状态 === '游戏中' &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    getWorldFloorEpoch(runtime) === epoch &&
    attributes.当前生命值 > 0;
  const notify = (content, type) => {
    if (current()) runtime.events?.emit?.('actor:notification', { id: actor.id, content, type });
  };
  const ports = {
    world: {
      get teleportPoints() {
        return points;
      },
      get currentFloor() {
        return world.当前层数;
      },
      get currentWeather() {
        return world.当前天气效果;
      },
    },
    game: {
      get developerMode() {
        return actor.attributes.开发者模式 === true || game.开发者模式;
      },
      get customTeleportDisabled() {
        return settings.禁用传送菜单;
      },
      get globalTeleportDisabled() {
        return globalSettings.禁用传送菜单;
      },
      get survivalChallenge() {
        return game.生存挑战激活;
      },
      get mode() {
        return game.游戏状态;
      },
    },
    effects: {
      notify,
      now: () => runtimeDateNow(runtime),
      random: () => {
        if (!current()) throw Object.assign(new Error('STALE_TELEPORT'), { code: 'STALE_TELEPORT' });
        const value = Reflect.apply(random, undefined, []);
        if (!current()) throw Object.assign(new Error('STALE_TELEPORT'), { code: 'STALE_TELEPORT' });
        return value;
      },
    },
    data: {
      get maxTeleportPoints() {
        return runtime.data.最大传送点数量;
      },
    },
    platform: { prompt: () => '' },
  };
  return { host, world, game, current, points, ports, notify };
}

async function commitTeleport(runtime, job) {
  const { actor, scope, destination, point } = job,
    pending = jobs.get(runtime);
  const ownsPoint = () =>
    scope.points.includes(point) &&
    point.id === destination.id &&
    point.名称 === destination.name &&
    point.层数 === destination.floor &&
    point.x === destination.x &&
    point.y === destination.y;
  if (!job.active || pending?.get(actor) !== job) return false;
  try {
    if (
      !scope.current() ||
      !ownsPoint() ||
      !canWorldActorTeleport(runtime, actor) ||
      !inspectTeleportMenuAccess(scope.ports).allowed ||
      scope.game.生存挑战激活 ||
      scope.world.当前天气效果.includes('诡魅')
    ) {
      recordReceipt(runtime, job, 'cancelled');
      return false;
    }
    job.committing = true;
    if (destination.floor !== scope.world.当前层数) {
      const request = requestWorldTeamTeleport(runtime, actor, point);
      const result = request?.queued ? await settleWorldTeamFloor(runtime, scope.host) : request;
      if (
        job.active &&
        isWorldActor(runtime, actor) &&
        runtime.nativeHost === scope.host &&
        !scope.host.closed
      )
        recordReceipt(runtime, job, result?.transitioned ? 'completed' : 'failed');
      return result;
    }
    const cell = scope.world.地牢[destination.y]?.[destination.x],
      cellTypes = runtime.data.单元格类型;
    // Exact original saved-point policy: monsters/items/colour bricks do not block, and
    // no landing callback is run. Only another actual multiplayer body adds an occupancy rule.
    if (
      !cell ||
      [cellTypes.墙壁, cellTypes.上锁的门].includes(cell.背景类型) ||
      runtime.players
        .list()
        .some(
          (body) => body !== actor && isWorldActorPresent(runtime, body) &&
            body.position.x === destination.x && body.position.y === destination.y,
        )
    ) {
      scope.notify('目标位置无法传送！可能已被阻挡。', '错误');
      recordReceipt(runtime, job, 'failed');
      return false;
    }
    if (!scope.current() || !ownsPoint() || !job.active) return false;
    const rooms = scope.world.房间地图;
    const origin = rooms[actor.position.y]?.[actor.position.x];
    Object.assign(actor.position, { x: destination.x, y: destination.y });
    if (origin !== -1 && origin != null && rooms[destination.y]?.[destination.x] !== origin) {
      const room = scope.world.房间列表.find((entry) => entry?.id === origin);
      if (room?.挑战状态?.进行中) failWorldActorRoomChallenge(runtime, actor, room, scope.current);
    }
    revealTeleportDestination(runtime, actor);
    markLocalIlluminationStale(runtime);
    recordReceipt(runtime, job, 'completed');
    runtime.events?.emit?.('actor:logging', {
      id: actor.id,
      content: `已传送到 ${destination.name}`,
      type: '信息',
    });
    return { teleported: true };
  } catch (error) {
    if (job.active && isWorldActor(runtime, actor) && runtime.nativeHost === scope.host && !scope.host.closed)
      recordReceipt(runtime, job, 'failed');
    throw error;
  } finally {
    if (pending?.get(actor) === job) pending.delete(actor);
    job.active = false;
    job.timer = null;
  }
}

/** No client coordinate, target floor, random draw, or ordinary save is execution authority. */
export function requestWorldTeleportPoint(runtime, actor, action) {
  if (!isTeleportPointAction(action)) return failure('INVALID');
  if (
    !isWorldActor(runtime, actor) ||
    runtime.state.network?.联机模式 ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed ||
    runtime.disposed
  )
    return failure('INVALID_ACTOR');
  if (
    !canWorldActorTeleport(runtime, actor) ||
    hasWorldEnding(runtime) ||
    isWorldEndingExecutionBusy(runtime)
  )
    return failure('BUSY');
  const scope = scopeFor(runtime, actor);
  if (!scope.current() || !isTeleportPointList(scope.points)) return failure('STALE_TELEPORT');
  if (!inspectTeleportMenuAccess(scope.ports).allowed) return failure('TELEPORT_UNAVAILABLE');
  if (!scope.current()) return failure('STALE_TELEPORT');
  switch (action.command) {
    case 'open':
      return { ok: true, opened: true };
    case 'save': {
      if (typeof scope.game.prng !== 'function') return failure('STALE_TELEPORT');
      const count = scope.points.length;
      scope.ports.platform.prompt = () => action.name ?? '';
      saveTeleportPoint(actor, scope.ports);
      if (!scope.current()) return failure('STALE_TELEPORT');
      if (scope.points.length === count) return failure('TELEPORT_SAVE_REJECTED');
      // The original ID consumes exactly one host PRNG draw. A repeated clock/random value
      // still cannot alias an earlier private point, and collision repair draws no randomness.
      const point = scope.points[count],
        baseId = point.id;
      let suffix = 0;
      while (scope.points.some((candidate) => candidate !== point && candidate.id === point.id))
        point.id = `${baseId}-${++suffix}`;
      return { ok: true, saved: true };
    }
    case 'delete': {
      if (!scope.points.some((point) => point.id === action.id)) return failure('NO_TELEPORT_POINT');
      deleteTeleportPoint(action.id, scope.ports);
      return scope.current() ? { ok: true, deleted: true } : failure('STALE_TELEPORT');
    }
    case 'execute': {
      // Developer menu access never bypassed the original execute weather/ring restriction.
      if (scope.world.当前天气效果.includes('诡魅') || scope.game.生存挑战激活)
        return failure('TELEPORT_UNAVAILABLE');
      const point = scope.points.find((candidate) => candidate.id === action.id);
      if (!point) return failure('NO_TELEPORT_POINT');
      if (jobs.get(runtime)?.has(actor)) return failure('TELEPORT_PENDING');
      const destination = { id: point.id, name: point.名称, floor: point.层数, x: point.x, y: point.y };
      let pending = jobs.get(runtime);
      if (!pending) {
        pending = new Map();
        jobs.set(runtime, pending);
      }
      const sequence = (sequences.get(runtime) ?? 0) + 1;
      if (!Number.isSafeInteger(sequence)) return failure('TELEPORT_SEQUENCE_EXHAUSTED');
      sequences.set(runtime, sequence);
      const job = {
        actor,
        scope,
        point,
        destination,
        sequence,
        actionSeq: Number.isSafeInteger(action.seq) ? action.seq : 0,
        active: true,
        committing: false,
        platform: runtime.platform,
        timer: null,
      };
      pending.set(actor, job);
      watch(runtime);
      recordReceipt(runtime, job, 'pending');
      try {
        // Native platform dispatches this independent callback into the existing host FIFO.
        // Never await the timer in the submitting action, queue behind ourselves, or sleep a room.
        job.timer = runtime.platform.setTimeout.call(undefined, () => commitTeleport(runtime, job), 350);
      } catch (error) {
        cancelWorldActorTeleportPoint(runtime, actor);
        throw error;
      }
      return { ok: true, used: true, pending: true };
    }
    default:
      return failure('INVALID');
  }
}
