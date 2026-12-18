export function createEndingStatistics(actor, capabilities) {
  if (actor == null) throw new TypeError('Ending statistics require an explicit actor');

  const 游戏时长秒 = Math.floor((capabilities.getNow() - capabilities.getStartTime()) / 1000);
  const 分钟 = Math.floor(游戏时长秒 / 60);
  const 秒 = 游戏时长秒 % 60;
  const 总金币 = capabilities.countGold(actor);

  return {
    游戏时长秒,
    总金币,
    rows: {
      游戏时长: { 数值: `${分钟}分 ${秒}秒`, 图标: capabilities.getTimeIcon() },
      击杀怪物: { 数值: `${capabilities.getKilledCount()}`, 图标: capabilities.getDeathIcon() },
      探索回合: { 数值: `${actor.totalTurns}`, 图标: capabilities.getFootIcon() },
      获得金币: { 数值: `${总金币}`, 图标: capabilities.getGoldIcon() },
      承受伤害: { 数值: `${actor.totalDamageTaken.toFixed(1)}`, 图标: capabilities.getRepairIcon() },
      最高层数: { 数值: `${capabilities.getFloor()}`, 图标: capabilities.getFlagIcon() },
    },
  };
}

export function createEndingRatingStatistics(actor, summary, capabilities) {
  if (actor == null) throw new TypeError('Ending rating statistics require an explicit actor');
  return {
    游戏时长秒: summary.游戏时长秒,
    击杀怪物: capabilities.getKilledCount(),
    获得金币: summary.总金币,
    回合数: actor.totalTurns,
    承受伤害: actor.totalDamageTaken,
  };
}

export function isHardcoreDefeat(是否胜利, capabilities) {
  return !是否胜利 && capabilities.isHardcore() && capabilities.getFloor() !== 15;
}
