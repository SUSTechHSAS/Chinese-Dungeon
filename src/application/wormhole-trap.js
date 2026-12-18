import { findRandomLegalWormholePosition, triggerWormholeTrap } from '../features/world/wormhole-trap.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (!actor) throw new TypeError('Wormhole trap requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Wormhole trap only has capabilities for the runtime local actor');
}

function createPorts(runtime, actor) {
  return {
    world: {
      get currentFloor() {
        return runtime.state.world.当前层数;
      },
      hasDungeonFloor: (floor) => runtime.state.world.所有地牢层.has(floor),
      get rooms() {
        return runtime.state.world.房间列表;
      },
      get lockedRooms() {
        return runtime.state.world.上锁房间列表;
      },
      get dungeonSize() {
        return runtime.state.world.地牢大小;
      },
      isWalkable(x, y) {
        return (
          runtime.state.world.地牢[y]?.[x] &&
          [runtime.data.单元格类型.房间, runtime.data.单元格类型.走廊].includes(
            runtime.state.world.地牢[y][x].背景类型,
          )
        );
      },
      get spawnPosition() {
        return actor.spawnPosition;
      },
      get survivalChallengeActive() {
        return runtime.state.game.生存挑战激活;
      },
    },
    game: {
      get random() {
        return runtime.state.game.prng;
      },
    },
    effects: {
      assertActor(selectedActor) {
        assertLocalActor(runtime, selectedActor);
      },
      get notify() {
        return runtime.rules.notifications.显示通知;
      },
      get updateViewport() {
        return runtime.rules.camera.更新视口;
      },
      get render() {
        return runtime.rules.renderer.绘制;
      },
      get handleLanding() {
        const landing = runtime.rules.turns.处理玩家着陆效果;
        return (...coordinates) => Reflect.apply(landing, undefined, [...coordinates, actor]);
      },
      get switchFloor() {
        return runtime.rules.floors.切换楼层;
      },
    },
    platform: {
      get setTimeout() {
        return runtime.platform.setTimeout;
      },
    },
  };
}

/** Bind the wormhole rule to this runtime's local actor; no remote actor/provider is installed. */
export function triggerWormholeTrapForRuntime(runtime, trap, actor) {
  // One player alone cannot change floors (the whole team changes at the stairs).
  if (isWorldActor(runtime, actor)) return false;
  assertLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime, actor));
  return triggerWormholeTrap(actor, trap, portsByRuntime.get(runtime));
}

export function findWormholePositionForRuntime(runtime, actor) {
  assertLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime, actor));
  return findRandomLegalWormholePosition(actor, portsByRuntime.get(runtime));
}
