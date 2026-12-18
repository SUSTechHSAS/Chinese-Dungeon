const exhausted = '#ff4444';
const available = '#4caf50';

const actorFields = Object.freeze({
  回合数限制: 'totalTurns',
  伤害限制: 'totalDamageTaken',
  死亡次数限制: 'deathCount',
});

function requireActor(actor) {
  if (actor == null) throw new TypeError('Victory display requires an explicit actor');
}

export function hasVisibleVictoryConditions(conditions) {
  return Object.values(conditions).some((value) => value > 0);
}

export function getRemainingConditionProgress(actor, condition, getLimit) {
  requireActor(actor);
  return Math.min(100, (actor[actorFields[condition]] / getLimit()) * 100);
}

export function getRemainingConditionColor(actor, condition, getLimit, failsAtLimit = false) {
  requireActor(actor);
  const current = actor[actorFields[condition]];
  const limit = getLimit();
  return (failsAtLimit ? current >= limit : current > limit) ? exhausted : available;
}

export function getRemainingConditionUpdate(actor, condition, getLimit, progress, color, decimal = false) {
  requireActor(actor);
  return {
    数值: 100 - progress,
    标签: decimal
      ? `${actor[actorFields[condition]].toFixed(1)} / ${getLimit()}`
      : `${actor[actorFields[condition]]} / ${getLimit()}`,
    颜色: color,
  };
}

export function getCurrentHealth(actor) {
  requireActor(actor);
  return actor.attributes.当前生命值;
}

export function getMinimumHealthColor(currentHealth, getLimit) {
  return currentHealth < getLimit() ? exhausted : available;
}

/** The floor is absolute HP; the meter shows the share of max HP (100 + bonus) and stays in 0–100. */
export function getMinimumHealthUpdate(currentHealth, getLimit, color, maxHealth = 100) {
  return {
    数值: Math.max(0, Math.min(100, (currentHealth / maxHealth) * 100)),
    标签: `≥ ${getLimit()}`,
    颜色: color,
  };
}
