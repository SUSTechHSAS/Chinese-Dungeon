import { bindLocalCellReset } from './cell-reset.js';
import { getLocalActor } from './actor-directory.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { isWorldActor } from './actor-rules.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { failRoomChallenge } from '../features/challenges/lifecycle.js';
import { getWorldActorNotification, getWorldActorLog } from './world-actor-feedback.js';

const localPorts = new WeakMap();
const deferredDepartures = new WeakMap();

/** The room owns its challenge state; these local capabilities do not grant remote authority. */
function challengeEffects(runtime) {
  // Wave/start/completion callbacks belong to the shared room lifecycle, not the headless
  // observer's browser UI. A voluntary departure uses the private actor adapter below.
  const sharedFeedback = (kind, ...args) => {
    if (runtime.disposed) return;
    for (const actor of runtime.players.list())
      (kind === 'notify' ? getWorldActorNotification : getWorldActorLog)(runtime, actor)(...args);
  };
  return {
    getNotify: () =>
      runtime.players?.localIsObserver === true
        ? (...args) => sharedFeedback('notify', ...args)
        : runtime.rules.notifications.显示通知,
    getLog: () =>
      runtime.players?.localIsObserver === true
        ? (...args) => sharedFeedback('log', ...args)
        : runtime.rules.notifications.添加日志,
    getResetCell: (actor) => bindLocalCellReset(runtime, actor),
    getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
    getRender: () => runtime.rules.renderer.绘制,
    getNextWave: () => runtime.rules.challenges.刷新挑战房间下一波,
    getComplete: () => runtime.rules.challenges.完成挑战,
    getSpawn: () => runtime.rules.challenges.生成挑战房间怪物,
    getCatalog: () => runtime.rules.catalog.获取所有可用的定义,
    getRandom: () => runtime.state.game.prng,
    getIsPositionAvailable: () => runtime.rules.placement.位置是否可用,
    getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
    getRewards: () => runtime.rules.rooms.生成奖励,
    getDrawHealth: (_actor, monster) => monster.绘制血条,
  };
}

export function getLocalRoomChallengePorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      get world() {
        return runtime.state.world;
      },
      get data() {
        return runtime.data;
      },
      get types() {
        return runtime.types;
      },
      getFloorEpoch: () => getWorldFloorEpoch(runtime),
      current: () => !runtime.disposed,
      get settings() {
        return runtime.state.game.自定义游戏设置;
      },
      isNetwork: () => runtime.players?.localIsObserver === true,
      get console() {
        return runtime.platform.console;
      },
      effects: challengeEffects(runtime),
    });
  return localPorts.get(runtime);
}

/** A native challenge ends only after its last registered body leaves the room. */
export function failWorldActorRoomChallenge(runtime, actor, room, hostCurrent = () => true, { wholeTeam = false } = {}) {
  const state = runtime.state,
    world = state.world,
    dungeon = world.地牢,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    directory = runtime.players;
  const check = () => {
    if (
      runtime.disposed ||
      runtime.state !== state ||
      state.world !== world ||
      world.地牢 !== dungeon ||
      world.当前层数 !== floor ||
      getWorldFloorEpoch(runtime) !== epoch ||
      runtime.players !== directory ||
      !isWorldActor(runtime, actor) ||
      !hostCurrent() ||
      !world.房间列表.includes(room)
    )
      throw Object.assign(new Error('STALE_ROOM_CHALLENGE'), { code: 'STALE_ROOM_CHALLENGE' });
  };
  check();
  if (room.类型 !== '挑战房间' || !room.挑战状态?.进行中) return false;
  // A downed teammate still occupies the arena and can be rescued. Transport-absent identities
  // retain their saves, but have no physical body in the current encounter.
  if (
    !wholeTeam && directory.list().some(
      (candidate) =>
        candidate !== actor &&
        isWorldActor(runtime, candidate) &&
        isWorldActorPresent(runtime, candidate) &&
        world.房间地图[candidate.position.y]?.[candidate.position.x] === room.id,
    )
  )
    return false;
  // A stone temporarily owns the same room geometry. Its native restore must finish before
  // ordinary challenge doors are restored; otherwise the arena lease/backup is corrupted.
  if (runtime.state.game.生存挑战激活 && room.isSurvivalChallenge === true) {
    let pending = deferredDepartures.get(runtime);
    if (!pending) deferredDepartures.set(runtime, (pending = new Map()));
    for (const [body, entry] of pending) if (!entry.current()) pending.delete(body);
    pending.set(actor, {
      room,
      current: () =>
        !runtime.disposed &&
        runtime.state === state &&
        state.world === world &&
        world.地牢 === dungeon &&
        world.当前层数 === floor &&
        getWorldFloorEpoch(runtime) === epoch &&
        runtime.players === directory &&
        isWorldActor(runtime, actor) &&
        hostCurrent() &&
        world.房间列表.includes(room),
    });
    return false;
  }
  const guarded =
    (operation) =>
    (...args) => {
      check();
      const result = operation(...args);
      check();
      return result;
    };
  failRoomChallenge(
    {
      actor,
      world,
      data: runtime.data,
      effects: {
        isNetwork: () => true,
        getNotify: () =>
          guarded((content, type, force, duration) =>
            runtime.events?.emit?.('actor:notification', { id: actor.id, content, type, force, duration }),
          ),
        getGenerateWalls: () => guarded(() => runtime.rules.rooms.生成墙壁.call(undefined)),
        getRender: () => guarded(() => undefined),
      },
    },
    room,
  );
  return true;
}

/** Downed and away bodies remain rescuable; actual removal releases the last room occupant. */
export function departWorldActorRoomChallenge(
  runtime,
  actor,
  hostCurrent = () => true,
  { removing = false } = {},
) {
  if (runtime.disposed || !isWorldActor(runtime, actor) || !hostCurrent()) return false;
  if (!removing && isWorldActorPresent(runtime, actor) && actor.attributes.当前生命值 <= 0) return false;
  const world = runtime.state.world,
    roomId = world.房间地图[actor.position.y]?.[actor.position.x],
    room = world.房间列表.find((candidate) => candidate?.id === roomId);
  if (room?.类型 !== '挑战房间' || !room.挑战状态?.进行中) return false;
  return failWorldActorRoomChallenge(runtime, actor, room, hostCurrent);
}

/** Bounded pending bodies only, on the stone's original host sweep; no extra timer or room scan. */
export function flushWorldActorRoomChallengeDepartures(runtime) {
  const pending = deferredDepartures.get(runtime);
  if (!pending) return 0;
  let failed = 0;
  for (const [actor, entry] of [...pending]) {
    if (!entry.current()) {
      pending.delete(actor);
      continue;
    }
    if (runtime.state.game.生存挑战激活 && entry.room.isSurvivalChallenge === true) continue;
    pending.delete(actor);
    const world = runtime.state.world;
    // A rescued/reconnected participant still in the room has not departed after all.
    if (
      isWorldActorPresent(runtime, actor) &&
      world.房间地图[actor.position.y]?.[actor.position.x] === entry.room.id
    )
      continue;
    if (failWorldActorRoomChallenge(runtime, actor, entry.room, entry.current)) failed++;
  }
  if (!pending.size) deferredDepartures.delete(runtime);
  return failed;
}
