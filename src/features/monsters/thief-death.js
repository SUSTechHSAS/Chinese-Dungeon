function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function tryDropAtOffsets(actor, thief, item, offsets, ports) {
  for (const [dx, dy] of offsets) {
    if (invoke(ports.effects.getPlaceItem, actor, [item, thief.x + dx, thief.y + dy])) return true;
  }
  return false;
}

const 金币落点 = [
  [0, 0],
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
  [1, -1],
  [1, 1],
  [-1, -1],
  [1, -1],
];

const 武器落点 = [
  [0, 0],
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

/** Return stored loot after the base damage operation has crossed alive -> defeated. */
export function settleThiefDeath(actor, thief, previousHealth, ports) {
  if (!actor) throw new TypeError('Thief death settlement requires an explicit actor');
  if (!(previousHealth > 0 && thief.当前生命值 <= 0)) return;

  if (thief.偷到的金币 > 0) {
    const Gold = ports.types.getGoldType(actor);
    const gold = new Gold({ 数量: thief.偷到的金币 });
    if (tryDropAtOffsets(actor, thief, gold, 金币落点, ports)) {
      invoke(ports.effects.getLog, actor, [`${thief.类型} 死亡，掉落了 ${thief.偷到的金币} 金币！`, '成功']);
    } else {
      invoke(ports.effects.getLog, actor, [`${thief.类型} 死亡，但未能掉落金币（周围无空间）`, '警告']);
    }
  }

  thief.偷到的武器列表.forEach((weapon) => {
    if (tryDropAtOffsets(actor, thief, weapon, 武器落点, ports)) {
      invoke(ports.effects.getLog, actor, [`${thief.类型} 死亡，掉落了 ${weapon.获取名称()}！`, '成功']);
      return;
    }

    invoke(ports.effects.getLog, actor, [
      `${thief.类型} 死亡，但未能掉落 ${weapon.获取名称()}（周围无空间）`,
      '警告',
    ]);
    if (invoke(ports.effects.getCollectItem, actor, [weapon, true])) {
      invoke(ports.effects.getLog, actor, [`${weapon.获取名称()} 已返回你的背包！`, '成功']);
    } else {
      invoke(ports.effects.getLog, actor, [`背包已满，无法返还 ${weapon.获取名称()}！`, '错误']);
    }
  });

  thief.偷到的武器列表 = [];
  invoke(ports.effects.getRefreshInventory, actor, []);
}
