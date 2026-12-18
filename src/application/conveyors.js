import { runtimeDateNow } from './runtime-clock.js';

import {
  getConveyorDefaults,
  processConveyorEffects,
  findConveyorFarthestReachable,
} from '../features/world/conveyors.js';
import { getLocalActor } from './actor-directory.js';
import { presentPlayerBodies as playerBodies } from './actor-rules.js';
import { isPreparingNetworkState } from './network-construction.js';

const portsByRuntime = new WeakMap();
const conveyorsByRuntime = new WeakMap();

/** Every conveyor this runtime constructed; the turn scan checks these instead of every cell. */
function conveyorRegistry(runtime) {
  let registry = conveyorsByRuntime.get(runtime);
  if (!registry) conveyorsByRuntime.set(runtime, (registry = new Set()));
  return registry;
}

export function registerConveyorForRuntime(runtime, conveyor) {
  if (isPreparingNetworkState(runtime)) return;
  conveyorRegistry(runtime).add(conveyor);
}

/** The authoritative graph, not temporary constructor defaults, owns network conveyor membership. */
export function refreshNetworkConveyors(runtime, items) {
  const placed = (item) => runtime.state.world.地牢[item.y]?.[item.x]?.关联物品 === item;
  const registry = new Set([...conveyorRegistry(runtime)].filter(placed));
  for (const item of items) if (item instanceof runtime.types.传送带 && placed(item)) registry.add(item);
  conveyorsByRuntime.set(runtime, registry);
}

function createPorts(runtime) {
  const world = {};
  for (const [name, key] of [
    ['size', '地牢大小'],
    ['dungeon', '地牢'],
    ['monsterAnimations', '怪物动画状态'],
  ])
    Object.defineProperty(world, name, { enumerable: true, get: () => runtime.state.world[key] });
  Object.defineProperty(world, 'conveyors', { enumerable: true, get: () => conveyorRegistry(runtime) });
  Object.defineProperty(world, 'redBlueSwitch', {
    get: () => runtime.state.world.红蓝开关状态,
    set: (value) => {
      runtime.state.world.红蓝开关状态 = value;
    },
  });
  Object.defineProperty(world, 'timers', {
    get: () => runtime.state.world.所有计时器,
    set: (value) => {
      runtime.state.world.所有计时器 = value;
    },
  });
  return {
    world,
    get localIsObserver() {
      return runtime.players?.localIsObserver === true;
    },
    cellTypes: {
      get monster() {
        return runtime.data.单元格类型.怪物;
      },
      get item() {
        return runtime.data.单元格类型.物品;
      },
    },
    types: {
      get conveyor() {
        return runtime.types.传送带;
      },
      get trashCan() {
        return runtime.types.垃圾桶;
      },
    },
    movement: {
      get canMove() {
        return runtime.rules.movement.检查移动可行性;
      },
    },
    conveyors: {
      get findReachable() {
        return runtime.rules.conveyors.寻找传送带最远可达点;
      },
    },
    placement: {
      get pushCreature() {
        return runtime.rules.placement.推开生物;
      },
    },
    /** Every player body other than `actor` (none with one player). */
    otherPlayers: (actor) => playerBodies(runtime).filter((body) => body !== actor),
    playerAt: (x, y, except) =>
      playerBodies(runtime).some((body) => body !== except && body.position.x === x && body.position.y === y),
    landing: (actor, oldX, oldY, newX, newY) =>
      Reflect.apply(runtime.rules.turns.处理玩家着陆效果, undefined, [oldX, oldY, newX, newY, actor]),
    camera: {
      get update() {
        return runtime.rules.camera.更新视口;
      },
    },
    now: () => runtimeDateNow(runtime),
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Conveyor effects require this runtime local actor');
}

export function processLocalConveyorEffects(runtime, actor) {
  requireLocalActor(runtime, actor);
  return processConveyorEffects(actor, getPorts(runtime));
}

export function findConveyorFarthestWithRuntime(runtime, ...args) {
  return findConveyorFarthestReachable(getPorts(runtime), ...args);
}

export function getConveyorDefaultsForRuntime(runtime, configuration = {}) {
  return getConveyorDefaults(configuration, runtime.state.world.上次放置的传送带);
}
