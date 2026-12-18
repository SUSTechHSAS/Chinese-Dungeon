/**
 * features/monsters/skills
 * Skill triggering only decides *whether* a skill fires: the timing must match and an independent
 * roll per skill must fall under its chance. The effect bodies live in the content catalog.
 */

/** A dead or skill-less monster never rolls, and each matching skill rolls on its own. */
export function triggerMonsterSkills(scope, monster, timing, extra = {}) {
  if (!monster.技能池 || monster.技能池.length === 0 || monster.当前生命值 <= 0) return;
  monster.技能池.forEach((技能) => {
    if (
      技能.触发时机 === timing &&
      Reflect.apply(scope.ports.effects.getRandom(scope.actor), undefined, []) < 技能.触发概率
    ) {
      技能.执行效果(monster, extra);
    }
  });
}
