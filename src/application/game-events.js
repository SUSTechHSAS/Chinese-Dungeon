import { triggerGameEvent } from '../features/game/event-dispatch.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';

export const id = 'application/game-events';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const world = {};
  Object.defineProperties(world, {
    timers: { get: () => runtime.state.world.所有计时器 ?? [] },
  });
  world.getSwitchState = (family) =>
    family === 'redBlue' ? runtime.state.world.红蓝开关状态 : runtime.state.world.绿紫开关状态;
  world.setSwitchState = (family, value) => {
    if (family === 'redBlue') runtime.state.world.红蓝开关状态 = value;
    else runtime.state.world.绿紫开关状态 = value;
  };

  return {
    world,
    types: {
      get detector() {
        return runtime.types.侦测器;
      },
    },
    notifications: {
      addLog: (...args) => runtime.rules.notifications.添加日志.call(void 0, ...args),
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Game event requires an explicit actor');
  if (actor !== getLocalActor(runtime)) throw new TypeError('Game event requires this runtime local actor');
}

/** Compatibility entry used by the original two-argument global binding. */
export function triggerGameEventForRuntime(runtime, eventType, eventPosition) {
  return triggerGameEvent(eventType, eventPosition, getPorts(runtime));
}

/** Actor-aware callback for player-owned workflows. */
export function getLocalGameEventForRuntime(runtime, actor) {
  const liveBinding = runtime.rules.events?.触发游戏事件;
  assertLocalActor(runtime, actor);
  return (eventType, eventPosition) => {
    if (typeof liveBinding === 'function') {
      return Reflect.apply(liveBinding, undefined, [eventType, eventPosition]);
    }
    return triggerGameEvent(eventType, eventPosition, getPorts(runtime));
  };
}

/** Detectors are shared-world rules; a native body's event never impersonates the observer. */
export function getWorldGameEventForRuntime(runtime, actor, isCurrent = () => true) {
  const world = runtime.state.world,
    dungeon = world.地牢,
    floor = world.当前层数,
    epoch = getWorldFloorEpoch(runtime),
    directory = runtime.players,
    liveBinding = runtime.rules.events?.触发游戏事件;
  return (eventType, eventPosition) => {
    if (
      runtime.disposed ||
      runtime.state.network?.联机模式 ||
      !isCurrent() ||
      runtime.state.world !== world ||
      world.地牢 !== dungeon ||
      world.当前层数 !== floor ||
      getWorldFloorEpoch(runtime) !== epoch ||
      runtime.players !== directory ||
      !isWorldActor(runtime, actor)
    )
      return false;
    if (typeof liveBinding === 'function')
      return Reflect.apply(liveBinding, undefined, [eventType, eventPosition]);
    if (typeof runtime.types.侦测器 !== 'function') return false;
    return triggerGameEvent(eventType, eventPosition, getPorts(runtime));
  };
}
