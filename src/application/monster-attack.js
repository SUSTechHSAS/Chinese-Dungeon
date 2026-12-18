import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { attackMonster } from '../features/monsters/attack.js';
import { getLocalActor } from './actor-directory.js';
import { shouldTickWorldSurvivalSource, shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import { captureMonsterActorTarget, isMonsterActorTargetable } from './monster-target-lifecycle.js';
import { isWorldActorPetPresent } from './world-actor-presence.js';

const localPorts = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Monster attack requires this runtime local actor');
}

function getPorts(runtime, Monster) {
  if (!localPorts.has(runtime)) {
    const check = (actor) => requireLocalActor(runtime, actor);
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      world: {
        getStatus(actor, monster) {
          check(actor);
          return runtime.state.world.怪物状态表.get(monster);
        },
      },
      target: {
        resolveSkillTarget(actor, monster) {
          check(actor);
          return resolveMonsterSkillTarget(getLocalMonsterTargetingScope(runtime), monster);
        },
        /** Every player body a base attack can hit. */
        bodies(actor) {
          check(actor);
          return getLocalMonsterTargetingScope(runtime).actors.filter((body) =>
            isMonsterActorTargetable(runtime, body),
          );
        },
        canTargetActor: (body) => isMonsterActorTargetable(runtime, body),
        captureActor: (body) => captureMonsterActorTarget(runtime, body),
        canTargetPet: (pet) =>
          getLocalMonsterTargetingScope(runtime).actors.some((body) =>
            isWorldActorPetPresent(runtime, body, pet),
          ),
      },
      types: {
        getPet(actor) {
          check(actor);
          return runtime.types.宠物;
        },
        getMonster(actor) {
          check(actor);
          return Monster;
        },
      },
      effects: {
        getPlayerDamage(actor) {
          check(actor);
          return runtime.rules.combat.伤害玩家;
        },
        getLog(actor) {
          check(actor);
          return runtime.rules.notifications.添加日志;
        },
        getCellEffect(actor) {
          check(actor);
          return runtime.rules.effects.计划显示格子特效;
        },
        getHealthBar(actor, monster) {
          check(actor);
          return monster.绘制血条;
        },
        getTriggerSkill(actor, monster) {
          check(actor);
          return monster.触发技能;
        },
      },
    });
  }
  return localPorts.get(runtime);
}

/** Local compatibility entry; base attacks do not register a remote player provider. */
export function attackLocalMonster(runtime, actor, monster, Monster) {
  requireLocalActor(runtime, actor);
  if (
    shouldTickWorldSurvivalMonster(runtime, monster) === false ||
    shouldTickWorldSurvivalSource(runtime, monster.目标) === false
  )
    return false;
  const owner = getLocalMonsterTargetingScope(runtime).actors.find(
    (body) =>
      body.position === monster.目标 ||
      body.activePets.includes(monster.目标) ||
      body.summons.includes(monster.目标),
  );
  if (owner && !isMonsterActorTargetable(runtime, owner)) return false;
  return attackMonster(actor, monster, getPorts(runtime, Monster));
}
