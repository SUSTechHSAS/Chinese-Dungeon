import { reclaimPlacedObstacle, togglePortableObstaclePlacement } from '../features/world/obstacles.js';
import { getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import { cancelActorObstaclePlacement, reclaimActorObstacle } from './world-actor-obstacles.js';

const portsByRuntime = new WeakMap();
const placedObstacleTargets = new WeakSet();

export function markLocalPlacedObstacleInteractionTarget(item, prototype) {
  if (Object.getPrototypeOf(item) === prototype) placedObstacleTargets.add(item);
}

export function isLocalPlacedObstacleInteractionTarget(item) {
  return item != null && placedObstacleTargets.has(item);
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Obstacle workflow requires this runtime local actor');
}

function createPorts(runtime) {
  const actor = getLocalActor(runtime);
  const assertActor = (selectedActor) => requireLocalActor(runtime, selectedActor);
  return {
    actor,
    assertActor,
    world: {
      getGrid: () => runtime.state.world.地牢,
    },
    types: {
      createPortableObstacle: (configuration) => new runtime.types.便携障碍物(configuration),
      getItemCellType: () => runtime.data.单元格类型.物品,
    },
    inventory: {
      getCollect: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.inventory.尝试收集物品;
      },
    },
    effects: {
      getNotify: () => runtime.rules.notifications.显示通知,
      getRender: () => runtime.rules.renderer.绘制,
    },
  };
}

export function getLocalObstaclePorts(runtime, actor) {
  requireLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function useLocalPortableObstacle(runtime, actor) {
  requireLocalActor(runtime, actor);
  // Full runtimes select the exact source through the registered inventory-use adapter.
  // A retained bare entity method cannot create a source-free placement session.
  if (runtime.players instanceof ActorDirectory && !runtime.state.network?.联机模式) {
    cancelActorObstaclePlacement(runtime, actor);
    return false;
  }
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.protocol?.enabled || runtime.session?.ready === false)
  )
    return false;
  return togglePortableObstaclePlacement(actor, getLocalObstaclePorts(runtime, actor));
}

export function reclaimLocalPlacedObstacle(runtime, actor, obstacle) {
  requireLocalActor(runtime, actor);
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.protocol?.enabled || runtime.session?.ready === false)
  )
    return false;
  if (runtime.players instanceof ActorDirectory && !runtime.state.network?.联机模式)
    return reclaimActorObstacle(runtime, actor, obstacle).used;
  return reclaimPlacedObstacle(actor, obstacle, getLocalObstaclePorts(runtime, actor));
}
