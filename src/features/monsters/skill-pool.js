/**
 * features/monsters/skill-pool
 * Choosing which skill a boss casts. Each boss composes its own pool — by phase or by distance —
 * but the pick itself is one rule, and the cooldown tick is another.
 */

/** Uniform pick over a non-empty pool. The pool is supplied by the caller, order included. */
export function pickMonsterSkill(scope, pool) {
  if (pool.length === 0) return null;
  return pool[
    Math.floor(Reflect.apply(scope.ports.effects.getRandom(scope.actor), undefined, []) * pool.length)
  ];
}

/**
 * Cooldown ticks walk a skill→remaining map. Bosses differ in which skills are exempt and in
 * whether the tick is certain, so the gate stays with the caller instead of merging into a policy.
 */
export function tickMonsterSkillCooldowns(map, { skip } = {}) {
  for (const 技能 in map) {
    if (map[技能] > 0 && !(skip ? skip(技能) : false)) map[技能]--;
  }
}
