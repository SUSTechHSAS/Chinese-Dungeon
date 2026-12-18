/** Initialize level, learned skills, and starting health using the current world profile. */
export function initializeMonsterProgression(monster, configuration, ports) {
  if (configuration.等级 !== undefined) {
    monster.等级 = configuration.等级;
    Object.values(ports.getSkillPool()).forEach((skill) => {
      if (monster.等级 >= skill.最低等级) {
        const baseProbability = skill.学习概率 || 0.1;
        const levelBonus = (monster.等级 - skill.最低等级) * 0.05;
        const finalProbability = Math.min(0.8, baseProbability + levelBonus);
        if (ports.random() < finalProbability) monster.技能池.push(skill);
      }
    });
  } else {
    monster.等级 = 1;
    const baseLevel = Math.max(1, ports.getCurrentFloor());
    const levelVariance = Math.floor(ports.random() * 4) - 1;
    const isElite = ports.random() < 0.1 + ports.getCurrentFloor() * 0.005;
    let finalLevel = Math.max(1, baseLevel + levelVariance);

    if (isElite) finalLevel += 3;
    if (ports.getGameStatus() === '游戏中' && !ports.isCustomLevel()) monster.等级 = finalLevel;
  }

  monster.当前生命值 = configuration.当前生命值 || monster.生命值;
}

export function calculateMonsterHealth(monster, ports) {
  const strengthCoefficient = ports.getStrengthCoefficient() || 1.0;
  const levelCoefficient = 1 + (monster.等级 - 1) * 0.1;
  let baseHealth = monster.基础生命值 * levelCoefficient;

  let scaledHealth = baseHealth + (monster.强化 ? 30 : 0);
  const permanentBuff = monster.永久增益?.find((buff) => buff.类型 === '永久强化');
  if (permanentBuff) scaledHealth = Math.round(scaledHealth * (1 + permanentBuff.值 / 10));

  return scaledHealth * strengthCoefficient;
}

export function calculateMonsterAttack(monster, ports) {
  if (monster.基础攻击力 === 0) return 0;
  const strengthCoefficient = ports.getStrengthCoefficient() || 1.0;
  const levelCoefficient = 1 + (monster.等级 - 1) * 0.12;
  let baseAttack = monster.基础攻击力 * levelCoefficient;

  let scaledAttack = baseAttack + (monster.强化 ? baseAttack * 0.5 : 0);
  const permanentBuff = monster?.永久增益?.find((buff) => buff.类型 === '永久力量');
  if (permanentBuff) scaledAttack += permanentBuff.值;

  return scaledAttack * strengthCoefficient;
}

export function calculateMonsterAttackRange(monster) {
  return monster.基础攻击范围 + (monster.强化 ? 1 : 0);
}

export function calculateMonsterMovementDistance(monster) {
  if (monster.基础移动距离 === 0) return 0;
  let distance = monster.基础移动距离 + (monster.强化 ? 1 : 0);
  const speedBuff = monster.永久增益?.find((buff) => buff.类型 === '永久速度');
  if (speedBuff) distance += speedBuff.值;
  return distance;
}

export function resolveMonsterColor(monster, ports) {
  if (ports.getStatusTable().get(monster)) return ports.getStatusTable().get(monster)?.颜色;
  return monster.强化 ? '#ff0000' : monster.基础颜色;
}

export function calculateMonsterDropRate(monster, ports) {
  return (monster.掉落概率 + (monster.强化 ? 0.1 : 0)) * ports.getDropRateMultiplier();
}
