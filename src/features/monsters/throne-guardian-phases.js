import { tickMonsterSkillCooldowns } from './skill-pool.js';

export function tickThroneGuardianSkillCooldowns(actor, monster, ports) {
  // Two skills stay frozen while their own condition holds; the tick itself is shared.
  tickMonsterSkillCooldowns(monster.技能冷却剩余, {
    skip: (技能) =>
      (技能 === '墓碑召唤' && monster.无敌) || (技能 === '召唤皇家卫队' && monster.皇家守卫列表.length > 2),
  });
}

export function attackThroneGuardian(actor, monster, ports) {
  monster.更新技能冷却(actor);
  switch (monster.当前阶段) {
    case 1:
      return monster.执行阶段一AI(actor);
    case 2:
      return monster.执行阶段二AI(actor);
    case 3:
      return monster.执行阶段三AI(actor);
  }
  return false;
}

export function runThroneGuardianPhaseOne(actor, monster, ports) {
  monster.皇家守卫列表 = monster.皇家守卫列表.filter(
    (卫兵) => 卫兵.当前生命值 > 0 && ports.world.所有怪物.includes(卫兵),
  );
  const 可用技能列表 = [];
  if (
    monster.技能冷却剩余.墓碑召唤 <= 0 &&
    monster.当前生命值 / monster.生命值 < 0.85 &&
    !monster.无敌 &&
    monster.激活的墓碑列表.length === 0 &&
    monster.无敌次数 <= 3
  )
    可用技能列表.push('墓碑召唤');
  if (monster.技能冷却剩余.圣光弹幕 <= 0) 可用技能列表.push('圣光弹幕');
  if (monster.技能冷却剩余.幽魂弹幕 <= 0) 可用技能列表.push('幽魂弹幕');
  if (monster.技能冷却剩余.王权冲锋 <= 0) 可用技能列表.push('王权冲锋');
  if (monster.技能冷却剩余.召唤皇家卫队 <= 0 && monster.皇家守卫列表.length < 2)
    可用技能列表.push('召唤皇家卫队');
  if (可用技能列表.length > 0) {
    const 选定技能名 = 可用技能列表[Math.floor(ports.random.prng.call(void 0) * 可用技能列表.length)];
    return monster[选定技能名](actor);
  }
  return monster.三连重劈(actor);
}

export function runThroneGuardianPhaseTwo(actor, monster, ports) {
  const 可用技能列表 = [];
  monster.皇家守卫列表 = monster.皇家守卫列表.filter(
    (卫兵) => 卫兵.当前生命值 > 0 && ports.world.所有怪物.includes(卫兵),
  );
  if (monster.技能冷却剩余.螺旋圣光 <= 0) 可用技能列表.push('螺旋圣光');
  if (monster.技能冷却剩余.十字审判 <= 0) 可用技能列表.push('十字审判');
  if (monster.技能冷却剩余.领域脉冲 <= 0) 可用技能列表.push('领域脉冲');
  if (monster.技能冷却剩余.裂隙跳跃 <= 0) 可用技能列表.push('裂隙跳跃');
  if (monster.技能冷却剩余.召唤混沌回响 <= 0) 可用技能列表.push('召唤混沌回响');
  if (
    monster.技能冷却剩余.墓碑召唤 <= 0 &&
    !monster.无敌 &&
    monster.激活的墓碑列表.length === 0 &&
    monster.无敌次数 <= 3
  )
    可用技能列表.push('墓碑召唤');
  if (monster.技能冷却剩余.圣光弹幕 <= 0) 可用技能列表.push('圣光弹幕');
  if (monster.技能冷却剩余.幽魂弹幕 <= 0) 可用技能列表.push('幽魂弹幕');
  if (monster.技能冷却剩余.王权冲锋 <= 0) 可用技能列表.push('王权冲锋');
  if (monster.技能冷却剩余.召唤皇家卫队 <= 0 && monster.皇家守卫列表.length < 2)
    可用技能列表.push('召唤皇家卫队');
  if (可用技能列表.length > 0) {
    const 选定技能名 = 可用技能列表[Math.floor(ports.random.prng.call(void 0) * 可用技能列表.length)];
    return monster[选定技能名](actor);
  }
  const 随机数 = ports.random.prng.call(void 0);
  if (随机数 < 0.5) {
    return monster.三连重劈(actor);
  } else {
    return monster.混沌之触(actor);
  }
}

export function runThroneGuardianPhaseThree(actor, monster, ports) {
  const 可用技能列表 = [];
  if (monster.技能冷却剩余.混沌风暴 <= 0) 可用技能列表.push('混沌风暴', '混沌风暴');
  if (monster.技能冷却剩余.生成混沌裂隙 <= 0) 可用技能列表.push('生成混沌裂隙', '生成混沌裂隙');
  if (monster.技能冷却剩余.无尽回响 <= 0) 可用技能列表.push('无尽回响');
  if (monster.技能冷却剩余.螺旋圣光 <= 0) 可用技能列表.push('螺旋圣光');
  if (monster.技能冷却剩余.十字审判 <= 0) 可用技能列表.push('十字审判');
  if (monster.技能冷却剩余.领域脉冲 <= 0) 可用技能列表.push('领域脉冲');
  if (monster.技能冷却剩余.裂隙跳跃 <= 0) 可用技能列表.push('裂隙跳跃');
  if (monster.技能冷却剩余.召唤混沌回响 <= 0) 可用技能列表.push('召唤混沌回响');
  if (
    monster.技能冷却剩余.墓碑召唤 <= 0 &&
    !monster.无敌 &&
    monster.激活的墓碑列表.length === 0 &&
    monster.无敌次数 <= 3
  )
    可用技能列表.push('墓碑召唤');
  if (monster.技能冷却剩余.圣光弹幕 <= 0) 可用技能列表.push('圣光弹幕');
  if (monster.技能冷却剩余.幽魂弹幕 <= 0) 可用技能列表.push('幽魂弹幕');
  if (monster.技能冷却剩余.王权冲锋 <= 0) 可用技能列表.push('王权冲锋');
  if (monster.技能冷却剩余.召唤皇家卫队 <= 0 && monster.皇家守卫列表.length < 2)
    可用技能列表.push('召唤皇家卫队');
  if (可用技能列表.length > 0) {
    const 选定技能名 = 可用技能列表[Math.floor(ports.random.prng.call(void 0) * 可用技能列表.length)];
    return monster[选定技能名](actor);
  }
  return monster.混沌之触(actor);
}

export function forceRandomThroneSkill(actor, monster, ports) {
  const 反击技能池 = [];
  if (monster.当前阶段 >= 1) {
    反击技能池.push('圣光弹幕', '幽魂弹幕', '召唤皇家卫队');
  }
  if (monster.当前阶段 >= 2) {
    反击技能池.push('混沌之触', '裂隙跳跃');
  }
  if (monster.当前阶段 >= 3) {
    反击技能池.push('生成混沌裂隙', '无尽回响');
  }
  const 选定技能名 = ports.skills.pick(actor, 反击技能池);
  if (选定技能名) monster[选定技能名](actor);
}
