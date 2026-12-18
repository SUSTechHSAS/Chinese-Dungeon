import { attackCentipede, attackCentipedePart } from '../features/monsters/centipede-attack.js';
import { getLocalActor } from './actor-directory.js';
import { attackLocalMonster } from './monster-attack.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';

const localPorts = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Centipede attack requires this runtime local actor');
}

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      data: {
        get dormantMonsterStatus() {
          return runtime.data.怪物状态.休眠;
        },
      },
      combat: {
        attack(actor, monster) {
          requireLocalActor(runtime, actor);
          return attackLocalMonster(runtime, actor, monster, runtime.types.怪物);
        },
      },
    });
  }
  return localPorts.get(runtime);
}

export function attackLocalCentipede(runtime, actor, monster, baseAttack) {
  requireLocalActor(runtime, actor);
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return false;
  return attackCentipede(actor, monster, {
    ...getPorts(runtime),
    combat: { attack: () => Reflect.apply(baseAttack, monster, []) },
  });
}

export function attackLocalCentipedePart(runtime, actor, part, baseAttack) {
  requireLocalActor(runtime, actor);
  if (shouldTickWorldSurvivalMonster(runtime, part) === false) return false;
  return attackCentipedePart(actor, part, {
    ...getPorts(runtime),
    combat: { attack: () => Reflect.apply(baseAttack, part, []) },
  });
}
