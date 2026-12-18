export function generateRoomItems(ports, generatedRooms = null) {
  const floorQualityWeight = Math.min(Math.floor(ports.world.currentFloor / 2), 1);
  let availableRooms = ports.world.roomList.filter((room) => room.类型 == '房间');
  if (generatedRooms) availableRooms = generatedRooms;
  availableRooms.forEach((room) => {
    const locked = ports.world.lockedRooms.some((candidate) => candidate.id === room.id);
    const roomType = locked ? '上锁房间' : '普通房间';
    const baseChance =
      (locked
        ? ports.data.itemGenerationConfig.基础概率.上锁房间
        : ports.data.itemGenerationConfig.基础概率.普通房间) * ports.game.customSettings.物品掉落率;
    let chance = baseChance;
    if (locked) chance += 0.1 + ports.world.currentFloor * 0.05;
    chance = Math.min(chance, 0.85);

    if (ports.getRandom() > chance) return;
    let itemCount = 1;
    if (locked) {
      while (ports.getRandom() < 0.8 + 0.1 * chance && itemCount <= 5) itemCount++;
      itemCount = Math.min(itemCount, 5);
    }
    for (let index = 0; index < itemCount; index++) {
      const qualityDistribution = Object.entries(ports.data.itemGenerationConfig.品质权重).reduce(
        (result, [quality, weight]) => {
          const totalWeight = weight[0] + weight[1] * floorQualityWeight;
          if (totalWeight > 0) result.push({ 品质: parseInt(quality), 权重: totalWeight });
          return result;
        },
        [],
      );
      const typeDistribution = ports.data.itemGenerationConfig.类型分布[roomType];
      const selectedType = ports.selectWeighted(typeDistribution);
      const availableItems = ports.world.itemPool[selectedType['类型']].filter(
        (item) =>
          ports.world.currentFloor >= item.最小层 && qualityDistribution.some((q) => q.品质 >= item.品质),
      );
      if (availableItems.length === 0) return;

      const targetQuality = ports.selectWeighted(
        qualityDistribution.map((quality) => ({ 值: quality.品质, 权重: quality.权重 })),
      );
      const candidates = availableItems.filter((item) => item.品质 >= targetQuality);
      if (candidates.length === 0) return;

      const selectedDefinition = candidates[Math.round(ports.getRandom() * (candidates.length - 1))];
      const item = new selectedDefinition.类({});
      if (locked) item.强化 = true;
      if (!ports.placeItemInRoom(item, room)) ports.console.log('物品放置失败，位置被占用');
    }
  });
}
