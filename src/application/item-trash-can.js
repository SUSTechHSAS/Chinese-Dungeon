import { updateTrashCan } from '../features/items/trash-can.js';
import { getLocalActor } from './actor-directory.js';
import { runWorldTimer } from './world-timer-context.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Trash-can countdown requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Trash-can countdown requires this runtime local actor');
}

function createPorts(runtime) {
  const world = {};
  Object.defineProperty(world, 'dungeon', { get: () => runtime.state.world.地牢 });

  return {
    assertActor: (actor) => assertLocalActor(runtime, actor),
    world,
    notifications: {
      getLog: () => runtime.rules.notifications.添加日志,
    },
    effects: {
      getCellEffect: () => runtime.rules.effects.计划显示格子特效,
    },
    lifecycle: {
      getPlayerDeath: () => runtime.rules.lifecycle.玩家死亡,
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function updateTrashCanForRuntime(runtime, trashCan, actor) {
  assertLocalActor(runtime, actor);
  return runWorldTimer(runtime, trashCan, (context) => {
    const base = getPorts(runtime);
    if (!context) return updateTrashCan(actor, trashCan, base);
    const targets = new Map();
    return updateTrashCan(actor, trashCan, {
      ...base,
      current: context.current,
      monsterCurrent: (monster) =>
        context.current() &&
        context.dungeon[context.y][context.x].关联怪物 === monster &&
        monster.当前生命值 > 0,
      actorTargets() {
        const contacts = context.actorTargets();
        for (const target of contacts) targets.set(target.actor, target);
        return contacts;
      },
      notifications: {
        getLog: (selected) =>
          selected === actor
            ? (...args) => context.current() && base.notifications.getLog(selected).call(void 0, ...args)
            : (...args) => targets.get(selected)?.notify(...args),
      },
      lifecycle: { getPlayerDeath: (selected) => (cause) => targets.get(selected)?.kill(cause) },
      effects: {
        getCellEffect:
          (selected) =>
          (...args) =>
            context.current() && base.effects.getCellEffect(selected).call(void 0, ...args),
      },
    });
  });
}
