/** Terrain interaction uses the cell captured before a possible river transfer. */
export function interactWithTerrain(actor, cell, world, effects) {
  if (cell.环境 === effects.getWaterType()) {
    exploreRiver(actor, cell, world, effects);
    return true;
  }
  if (cell.环境 === effects.getGrassType()) {
    searchGrass(actor, cell, effects);
    return true;
  }
  return false;
}

function exploreRiver(actor, cell, world, effects) {
  if (cell.已探索暗河) {
    effects.getNotify().call(void 0, '这片水域似乎很平静，没有什么特别的。', '信息');
    return;
  }
  // Even an unsuccessful energy payment marks this cell as explored.
  cell.已探索暗河 = true;
  if (!effects.getSpendEnergy(actor).call(void 0, 10)) {
    effects.getNotify().call(void 0, '能量不足，无法探索水下！', '错误');
    return;
  }
  if (!(effects.getRandom().call(void 0) < 0.1)) {
    effects.getNotify().call(void 0, '你在水中摸索了一番，什么也没发现。', '信息');
    return;
  }
  const cells = [];
  for (let y = 0; y < world.getSize(); y++) {
    for (let x = 0; x < world.getSize(); x++) {
      if (
        world.getGrid()[y]?.[x]?.环境 === effects.getWaterType() &&
        (x !== actor.position.x || y !== actor.position.y) &&
        (!effects.canRiverLand || effects.canRiverLand(actor, x, y))
      )
        cells.push({ x, y });
    }
  }
  if (!cells.length) {
    effects.getNotify().call(void 0, '你感觉到水下有股暗流，但它无处可去。', '信息');
    return;
  }
  const target = cells[Math.floor(effects.getRandom().call(void 0) * cells.length)];
  const oldX = actor.position.x;
  const oldY = actor.position.y;
  actor.position.x = target.x;
  actor.position.y = target.y;
  effects.getLanding(actor).call(void 0, oldX, oldY, actor.position.x, actor.position.y);
  effects.getCamera().call(void 0, true);
  effects.getNotify().call(void 0, '你发现了地下暗河，被水流卷到了另一片水域！', '成功', true);
}

function searchGrass(actor, cell, effects) {
  if (!effects.getSpendEnergy(actor).call(void 0, 2)) {
    effects.getNotify().call(void 0, '能量不足，无法搜索草地！', '错误');
    return;
  }
  if (effects.getRandom().call(void 0) < 0.15) {
    // Resolve all four constructors before drawing the choice, as in the original pool.
    const seeds = effects.getSeedTypes();
    const Seed = seeds[Math.floor(effects.getRandom().call(void 0) * seeds.length)];
    const seed = new Seed({ 数量: 1 });
    if (effects.getCollect(actor).call(void 0, seed, true)) {
      effects.getNotify().call(void 0, `你在草地里找到了一个 ${seed.名称}！`, '成功');
    } else {
      actor.attributes.当前能量值 = Math.min(
        100,
        actor.attributes.当前能量值 + (2 / effects.getInitialEnergy()) * 100,
      );
      effects.getNotify().call(void 0, '你在草地里发现了一些东西，但背包满了！', '警告');
    }
  } else {
    effects.getNotify().call(void 0, '你在草地里仔细搜索了一番，但什么也没找到。', '信息');
  }
  cell.环境 = null;
}
