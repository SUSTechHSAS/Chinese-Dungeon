import {
  interactWithMagicCrystal,
  interactWithTrophy,
  interactWithVictoryFlag,
} from '../features/items/special-object-interactions.js';

import { checkLocalVictoryConditions } from './victory-conditions.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { interactNativeMagicCrystal } from './world-special-floor-objectives.js';
import { interactWorldEnding } from './world-final-ending.js';

export const id = 'application/item-special-interactions';

const portsByRuntime = new WeakMap();
const targetsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Special object interaction requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Special object interaction requires this runtime local actor');
}

function targetsFor(runtime) {
  let targets = targetsByRuntime.get(runtime);
  if (!targets) {
    targets = new WeakMap();
    targetsByRuntime.set(runtime, targets);
  }
  return targets;
}

export function markLocalSpecialObjectInteractionTarget(runtime, item, prototype) {
  if (Object.getPrototypeOf(item) !== prototype) return;
  targetsFor(runtime).set(item, prototype.尝试互动);
}

export function isLocalSpecialObjectInteractionTarget(runtime, item) {
  return targetsByRuntime.get(runtime)?.has(item) ?? false;
}

export function getLocalSpecialObjectInteractionForRuntime(runtime, actor, item) {
  assertLocalActor(runtime, actor);
  const registered = targetsByRuntime.get(runtime)?.get(item);
  const method = item?.尝试互动;
  if (registered !== method) return method;
  return (...args) => Reflect.apply(method, item, [actor, ...args]);
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  const world = {};
  Object.defineProperties(world, {
    rooms: { get: () => runtime.state.world.房间列表 },
    monsters: { get: () => runtime.state.world.所有怪物 },
    dungeon: { get: () => runtime.state.world.地牢 },
  });

  return {
    assertActor,
    world,
    data: {
      get itemCellType() {
        return runtime.data.单元格类型.物品;
      },
    },
    settings: {
      clearAllMonsters(actor) {
        assertActor(actor);
        return runtime.state.game.自定义全局设置.胜利条件.清除所有怪物;
      },
    },
    types: {
      isRangedTrap(actor, monster) {
        assertActor(actor);
        return monster instanceof runtime.types.远射陷阱;
      },
    },
    effects: {
      notify(actor, ...args) {
        assertActor(actor);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
      draw(actor) {
        assertActor(actor);
        return runtime.rules.renderer.绘制.call(void 0);
      },
    },
    objectives: {
      checkCrystalObjective(actor) {
        assertActor(actor);
        return runtime.rules.specialLevels.检查所有水晶状态.call(void 0);
      },
    },
    victory: {
      check(actor) {
        assertActor(actor);
        return checkLocalVictoryConditions(runtime, actor);
      },
    },
    settlement: {
      show(actor) {
        assertActor(actor);
        return runtime.rules.input.显示结算界面.call(void 0, true, undefined, actor);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function interactMagicCrystalForRuntime(runtime, crystal, actor) {
  if (isWorldActor(runtime, actor)) return interactNativeMagicCrystal(runtime, actor, crystal);
  if (runtime.players?.localIsObserver === true) return false;
  if (runtime.state.network?.联机模式 && runtime.session?.protocol?.enabled) return false;
  assertLocalActor(runtime, actor);
  return interactWithMagicCrystal(actor, crystal, getPorts(runtime));
}

export function interactVictoryFlagForRuntime(runtime, flag, actor) {
  if (isWorldActor(runtime, actor)) return interactWorldEnding(runtime, actor, flag).used === true;
  if (
    runtime.players?.localIsObserver === true ||
    (runtime.state.network?.联机模式 && runtime.session?.protocol?.enabled)
  )
    return false;
  assertLocalActor(runtime, actor);
  return interactWithVictoryFlag(actor, flag, getPorts(runtime));
}

export function interactTrophyForRuntime(runtime, trophy, actor) {
  if (isWorldActor(runtime, actor)) return interactWorldEnding(runtime, actor, trophy).used === true;
  if (
    runtime.players?.localIsObserver === true ||
    (runtime.state.network?.联机模式 && runtime.session?.protocol?.enabled)
  )
    return false;
  assertLocalActor(runtime, actor);
  return interactWithTrophy(actor, trophy, getPorts(runtime));
}
