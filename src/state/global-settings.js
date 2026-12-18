/** These historical schemas differ; callers must name their lifecycle profile explicitly. */
export function createGlobalSettings(profile) {
  if (profile !== 'initial' && profile !== 'reset' && profile !== 'restore') {
    throw new TypeError('Global settings profile must be initial, reset or restore');
  }
  return {
    初始生命值: 100,
    初始能量值: 100,
    初始背包容量: 12,
    玩家属性: {
      移动步数: 1,
      攻击加成: 0,
      防御加成: 0,
      ...(profile === 'reset' ? { 死亡次数限制: 0 } : {}),
    },
    胜利条件: {
      回合数限制: 0,
      伤害限制: 0,
      生命下限: 0,
      清除所有怪物: false,
      ...(profile !== 'reset' ? { 死亡次数限制: 0 } : {}),
    },
    全局天气: [],
    禁用传送菜单: false,
    ...(profile === 'initial' ? { 禁用大地图: false } : {}),
    诡魅天气怪物层级: 1,
    奖励物品层级: 1,
  };
}
