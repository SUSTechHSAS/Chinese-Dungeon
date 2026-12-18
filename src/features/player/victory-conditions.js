/**
 * Player-owned victory checks. The runtime supplies the condition snapshot and
 * presentation capabilities; no module-global player is consulted here.
 */
export function checkVictoryConditions(actor, conditions, effects) {
  if (actor == null) throw new TypeError('Victory conditions require an explicit actor');

  const currentHealth = actor.attributes.当前生命值;
  const failures = [];
  if (conditions.死亡次数限制 > 0 && actor.deathCount >= conditions.死亡次数限制) {
    failures.push(`超过了最大死亡次数 (${conditions.死亡次数限制 - 1})`);
  }
  if (conditions.回合数限制 > 0 && actor.totalTurns > conditions.回合数限制) {
    failures.push(`超过了回合数限制 (${actor.totalTurns}/${conditions.回合数限制})`);
  }
  if (conditions.伤害限制 > 0 && actor.totalDamageTaken > conditions.伤害限制) {
    failures.push(`承受伤害过多 (${actor.totalDamageTaken.toFixed(1)}/${conditions.伤害限制})`);
  }
  if (conditions.生命下限 > 0 && currentHealth < conditions.生命下限) {
    // The floor is absolute HP (max HP is 100 + bonus), so it is not shown as a percentage.
    failures.push(`生命值过低 (${currentHealth.toFixed(1)} / ${conditions.生命下限})`);
  }

  if (failures.length > 0) {
    effects.showNotification(`胜利条件未达成：${failures.join('，')}。`, '错误', true);
  } else {
    effects.showVictory();
  }
}
