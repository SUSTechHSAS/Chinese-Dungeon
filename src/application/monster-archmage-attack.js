import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { getLocalActor } from './actor-directory.js';
import { captureMonsterActorTarget, captureMonsterActorPresence } from './monster-target-lifecycle.js';
import {
  listMonsterAreaTargets,
  captureMonsterAreaSource,
  captureMonsterAreaPet,
} from './monster-area-targets.js';

const localPorts = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Archmage attack requires this runtime local actor');
}

function getPorts(runtime, Archmage) {
  if (!localPorts.has(runtime)) {
    const ports = {
      world: {},
      data: {},
      types: { archmage: Archmage },
      target: {
        captureActor: (target) => captureMonsterActorTarget(runtime, target),
        captureActorPresence: (target) => captureMonsterActorPresence(runtime, target),
        capturePet: (owner, pet) => captureMonsterAreaPet(runtime, owner, pet),
        captureSource: (_actor, monster) => captureMonsterAreaSource(runtime, monster),
        listAreaTargets(actor) {
          requireLocalActor(runtime, actor);
          return listMonsterAreaTargets(runtime);
        },
        resolveSkillTarget(actor, monster) {
          requireLocalActor(runtime, actor);
          return resolveMonsterSkillTarget(getLocalMonsterTargetingScope(runtime), monster);
        },
      },
      effects: {
        getRandom(actor) {
          requireLocalActor(runtime, actor);
          return runtime.state.game.prng;
        },
        getMovementCheck(actor) {
          requireLocalActor(runtime, actor);
          return runtime.rules.movement.检查移动可行性;
        },
        getPlayerDamage(actor) {
          requireLocalActor(runtime, actor);
          return runtime.rules.combat.伤害玩家;
        },
        getPlanCellEffects(actor) {
          requireLocalActor(runtime, actor);
          return runtime.rules.effects.计划显示格子特效;
        },
        getLog(actor) {
          requireLocalActor(runtime, actor);
          return runtime.rules.notifications.添加日志;
        },
        getMonsterMethod(actor, monster, name) {
          requireLocalActor(runtime, actor);
          return monster[name];
        },
        isActorBoundSpell(actor, _monster, name, method) {
          requireLocalActor(runtime, actor);
          return (
            ['火球术', '冰冻术', '传送术', '召唤术', '隐身术', '分身术'].includes(name) &&
            method === Archmage.prototype[name]
          );
        },
        getOrdinaryAttack(actor, monster) {
          requireLocalActor(runtime, actor);
          return monster.普通攻击;
        },
      },
    };
    Object.defineProperties(ports.world, {
      dungeon: { get: () => runtime.state.world.地牢 },
      monsterStatuses: { get: () => runtime.state.world.怪物状态表 },
      currentFloor: { get: () => runtime.state.world.当前层数 },
    });
    Object.defineProperty(ports.data, 'cellTypes', { get: () => runtime.data.单元格类型 });
    Object.defineProperty(ports.data, 'monsterStates', { get: () => runtime.data.怪物状态 });
    localPorts.set(runtime, ports);
  }
  return localPorts.get(runtime);
}

/** Only the selected runtime-local actor may enter the legacy archmage attack chain. */
export function getLocalMonsterArchmageAttackPorts(runtime, actor, Archmage) {
  requireLocalActor(runtime, actor);
  return getPorts(runtime, Archmage);
}
