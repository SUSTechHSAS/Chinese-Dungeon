const rewardTypes = [
  '迅捷卷轴',
  '秘银锁甲',
  '跃迁卷轴',
  '真言卷轴',
  '调试工具',
  '湮灭卷轴',
  '贪婪卷轴',
  '附魔卷轴',
  '回旋镖',
  '冰霜法杖',
  '剧毒匕首',
  '重力锤',
  '闪电链法杖',
  '大地猛击锤',
  '穿云箭',
  '荆棘鞭',
  '能量药水',
  '狂暴药水',
  '神龟药水',
  '治疗药水',
  '透视药水',
  '隐身药水',
  '橡木法杖',
  '金币手枪',
  '寻宝戒指',
  '炸弹',
  '冰盾',
  '重铸台',
  '神秘商人',
  '探险家',
  '喷火枪',
  '背包扩容祭坛',
  '水母',
  '金币',
];

export function recordMovementSequenceDirection(actor, movement, ports) {
  ports.assertActor(actor);
  const direction =
    Math.sign(movement.dy) === -1
      ? '上'
      : Math.sign(movement.dy) === 1
        ? '下'
        : Math.sign(movement.dx) === -1
          ? '左'
          : Math.sign(movement.dx) === 1
            ? '右'
            : '';
  if (direction) actor.lastMoveDirection = direction;
  if (ports.shouldRecord(actor)) actor.movementHistory.push(direction);
  const historyLength = actor.movementHistory.length;
  const sequenceLength = ports.getSequence().length;
  if (historyLength > sequenceLength) {
    const setMovementHistory = ports.getMovementHistorySetter(actor);
    setMovementHistory(actor.movementHistory.slice(-ports.getSequence().length));
  }
}

export function awardMovementSequence(actor, ports) {
  ports.assertActor(actor);
  if (actor.movementHistory.join(',') !== ports.getSequence().join(',')) return;
  const roomId = ports.getRoomId(actor);
  if (roomId !== -1) {
    const rewards = ports.getRewardTypes();
    rewards.forEach((Type) => {
      const placeReward = ports.getPlaceReward();
      const reward = new Type({ 数量: Type === ports.getGoldType() ? 64 : 1 });
      const room = ports.getRoom(roomId);
      placeReward.call(void 0, reward, room);
    });
    if (!ports.wasAwarded()) {
      ports.getNotify().call(void 0, '你被加强了，快上！', '信息', true);
      ports.setAwarded(true);
    }
  }
  actor.movementHistory = [];
}
