function invoke(callback, ...args) {
  return Reflect.apply(callback, undefined, args);
}

function drawRandom(ports) {
  return invoke(ports.random);
}

/** Place the generated recipe scrolls used by ordinary and maze floors. */
export function generateAndPlaceRandomRecipeScrolls(ports, 层数) {
  if (层数 === null || 层数 < 0) {
    return;
  }

  const 卷轴数量 = 1 + Math.floor(drawRandom(ports) * 层数);
  let 成功放置数量 = 0;

  for (let i = 0; i < 卷轴数量; i++) {
    const 新配方 = invoke(ports.recipes.generateRandomFusionRecipe, 层数);

    if (新配方) {
      ports.console.log(`为第 ${层数} 层生成了新的配方知识: ${新配方.说明}`);

      const 配方物品 = new ports.types.recipeScroll({
        recipeData: 新配方,
        层数: 层数,
      });

      const 可用房间 = ports.world.roomList.filter(
        (房间) => 房间.类型 === '房间' && !ports.world.lockedRooms.some((r) => r.id === 房间.id),
      );

      if (可用房间.length > 0) {
        const 目标房间 = 可用房间[Math.floor(drawRandom(ports) * 可用房间.length)];
        if (invoke(ports.placement.placeItemInRoom, 配方物品, 目标房间)) {
          成功放置数量++;
        } else {
          ports.console.warn(`无法在房间 ${目标房间.id} 为配方 "${新配方.说明}" 找到放置位置。`);
        }
      } else {
        ports.console.warn('没有找到合适的房间来放置配方卷轴。');
      }
    }
  }

  if (成功放置数量 > 0) {
    ports.console.log(`在第 ${层数} 层成功放置了 ${成功放置数量} 个配方卷轴。`);
  }
}
