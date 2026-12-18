export function generateRoomRewards(ports, room) {
  const rewardCount = 3;
  const rewards = [];

  const rewardLevel =
    ports.game.mode === '地图编辑器' || ports.game.mode === '编辑器游玩' || ports.game.isCustomLevel
      ? ports.game.customSettings.奖励物品层级 || 0
      : Math.max(ports.world.currentFloor, 0);
  const nextLevel = rewardLevel + 1;

  const baseQualityWeights = [
    { 品质: 1, 权重: 20 },
    { 品质: 2, 权重: 35 },
    { 品质: 3, 权重: 25 },
    { 品质: 4, 权重: 15 },
    { 品质: 5, 权重: 5 },
  ];

  let selected = false;
  let attemptCount = 0;
  const generatedNames = new Set();

  for (let i = 0; i < rewardCount; i++) {
    selected = false;
    attemptCount = 0;
    while (!selected && attemptCount < 100) {
      const candidateItems = Object.values(ports.world.itemPool)
        .flat()
        .filter((itemConfig) => {
          const previewItem = new itemConfig.类({});
          return (
            itemConfig.最小层 <= nextLevel &&
            previewItem.类型 !== '工具' &&
            itemConfig.类.name !== '神秘商人' &&
            itemConfig.类.name !== '探险家' &&
            itemConfig.类.name !== '物品祭坛' &&
            itemConfig.类.name !== '耐久祭坛' &&
            itemConfig.类.name !== '背包扩容祭坛' &&
            itemConfig.类.name !== '重铸台' &&
            itemConfig.类.name !== '折跃门' &&
            itemConfig.类.name !== '寻宝戒指' &&
            itemConfig.类.name !== '配方卷轴' &&
            itemConfig.类.name !== '钥匙' &&
            itemConfig.类.name !== '金币'
          );
        });

      if (candidateItems.length === 0) {
        attemptCount = 100;
        continue;
      }

      let selectedItemTemplate = null;
      let qualityAttemptCount = 0;
      while (!selectedItemTemplate && qualityAttemptCount < 50) {
        const targetQuality = ports.spawning.chooseWeighted.call(
          ports.legacyReceiver,
          baseQualityWeights.map((quality) => ({
            值: quality.品质,
            权重: quality.权重,
          })),
        );
        const qualityItems = candidateItems.filter((item) => item.品质 === targetQuality);

        if (qualityItems.length > 0) {
          selectedItemTemplate =
            qualityItems[Math.floor(ports.game.prng.call(ports.legacyReceiver) * qualityItems.length)];
        }
        qualityAttemptCount++;
      }

      if (!selectedItemTemplate) {
        selectedItemTemplate =
          candidateItems[Math.floor(ports.game.prng.call(ports.legacyReceiver) * candidateItems.length)];
      }

      if (selectedItemTemplate) {
        const item = new selectedItemTemplate.类({
          数量: 1,
          强化: ports.game.prng.call(ports.legacyReceiver) < 0.2 + Math.min(rewardLevel, 10) * 0.05,
          已解锁: true,
        });

        if (!generatedNames.has(item.名称) && item.是否正常物品) {
          rewards.push(item);
          generatedNames.add(item.名称);
          selected = true;
        }
      }
      attemptCount++;
    }
  }

  rewards.forEach((item) => {
    ports.placement.placeItemInRoom.call(ports.legacyReceiver, item, room, ports.cellTypes.item, false, true);
  });
}
