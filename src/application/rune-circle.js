import { getLocalActorScope } from './actor-directory.js';
import { assertRuleActor, statusTypeFor, protectionFor } from './actor-rules.js';

import { victimAtCell } from '../features/world/effect-victim.js';
import {
  applyRuneCircleEffect,
  getRuneCircleColorTable,
  registerRuneCircleTimer,
  updateRuneCircle,
} from '../features/world/rune-circle-lifecycle.js';

export const id = 'application/rune-circle';

const portsByRuntime = new WeakMap();

function assertRuneActor(runtime, actor) {
  // The shared turn's engine context may select a different real body standing on the rune.
  // Only the runtime local actor or an actually registered native body is executable.
  assertRuleActor(runtime, actor, 'Rune-circle effects');
}

function createPorts(runtime) {
  const world = {
    get timers() {
      return runtime.state.world.所有计时器;
    },
    get monsters() {
      return runtime.state.world.所有怪物;
    },
    getVictimAtCell: (x, y) => victimAtCell(getLocalActorScope(runtime).actors, x, y),
  };
  const data = {};
  Object.defineProperties(data, {
    effectNameIds: { get: () => runtime.data.效果名称编号映射 },
    effectColors: { get: () => runtime.data.效果颜色编号映射 },
  });
  return {
    world,
    data,
    actor: {
      assertActor: (actor) => assertRuneActor(runtime, actor),
      isProtected: (actor, entity) => Reflect.apply(protectionFor(runtime, actor), void 0, [entity, actor]),
      createPlayerStatus: (actor, definition) => {
        assertRuneActor(runtime, actor);
        const Status = statusTypeFor(runtime, actor);
        return new Status(
          definition.type,
          definition.color,
          definition.icon,
          definition.duration,
          null,
          null,
          null,
          definition.strength,
        );
      },
      createMonsterStatus: (actor, monster, definition) => {
        assertRuneActor(runtime, actor);
        const Status = statusTypeFor(runtime, actor);
        return new Status(
          definition.type,
          definition.color,
          definition.icon,
          definition.duration,
          null,
          null,
          monster,
          definition.strength,
        );
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function registerRuneCircleTimerForRuntime(runtime, item) {
  return registerRuneCircleTimer(item, getPorts(runtime));
}

export function updateRuneCircleForRuntime(runtime, item, actor, applyEffect = null) {
  const ports = getPorts(runtime);
  return updateRuneCircle(actor, item, ports, applyEffect);
}

export function applyRuneCircleEffectForRuntime(runtime, item, actor) {
  return applyRuneCircleEffect(actor, item, getPorts(runtime));
}

export function getRuneCircleColorTableForRuntime(runtime) {
  return getRuneCircleColorTable(getPorts(runtime));
}
