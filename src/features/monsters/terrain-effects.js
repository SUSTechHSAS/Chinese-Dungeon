function createFireStatus(monster, duration, intensity, ports) {
  new ports.types.statusEffect(
    '火焰',
    ports.data.effectColorIds[ports.data.effectNameIds.火焰],
    '火',
    duration,
    null,
    null,
    monster,
    intensity,
  );
}

export function processMonsterTerrainEffect(monster, ports) {
  const switchItem = ports.world.dungeon[monster.y][monster.x]?.关联物品;
  if (
    switchItem &&
    (switchItem instanceof ports.types.redBlueSwitch || switchItem instanceof ports.types.greenPurpleSwitch)
  ) {
    switchItem.使用();
  }

  const cell = ports.world.dungeon[monster.y]?.[monster.x];
  if (!cell) return;

  if (cell.环境 === ports.data.environments.岩浆) {
    monster.受伤(15, '岩浆');
    if (monster.当前生命值 <= 0) return;
    createFireStatus(monster, 4, 4, ports);
  }

  if (cell.环境 === ports.data.environments.水 || cell.环境 === ports.data.environments.血水) {
    const status = ports.world.monsterStatuses.get(monster);
    if (status && status.类型 === '火焰') {
      status.移除状态();
      ports.effects.getAddLog().call(void 0, `${monster.类型} 在水中熄灭了火焰！`, '信息');
    }
  }

  if (ports.world.dungeon[monster.y][monster.x]?.关联物品 instanceof ports.types.fireItem) {
    const fire = ports.world.dungeon[monster.y][monster.x].关联物品;
    const intensity = fire.自定义数据.get('火焰强度') ?? 1;
    const duration = fire.自定义数据.get('火焰持续') ?? 3;
    createFireStatus(monster, duration, intensity, ports);
    ports.effects.getAddLog().call(void 0, `${monster.类型} 踩到了火焰，着火了！`, '警告');
  } else if (ports.world.dungeon[monster.y][monster.x]?.关联物品 instanceof ports.types.thornBush) {
    const bush = ports.world.dungeon[monster.y][monster.x].关联物品;
    const nativeContact = ports.getNativeThornContact?.(bush, monster);
    if (nativeContact) nativeContact();
    else {
      const damage = ports.world.dungeon[monster.y][monster.x]?.关联物品?.自定义数据.get('伤害');
      monster.受伤(damage, '荆棘丛');
      ports.effects.getAddLog().call(void 0, `${monster.类型} 踩进了荆棘丛，受到 ${damage} 点伤害！`, '警告');
      bush.发挥效果 = true;
      if (monster.当前生命值 <= 0 || cell.关联物品 !== bush) return;
      if (
        ports.random.getPrng().call(void 0) <
        ports.world.dungeon[monster.y][monster.x]?.关联物品?.自定义数据.get('减速概率')
      ) {
        new ports.types.statusEffect(
          '缓慢',
          ports.data.effectColorIds[ports.data.effectNameIds.缓慢],
          '慢',
          ports.world.dungeon[monster.y][monster.x]?.关联物品?.自定义数据.get('减速回合'),
          null,
          null,
          monster,
          1,
        );
        ports.effects.getAddLog().call(void 0, `${monster.类型} 被荆棘缠绕，移动变慢了！`, '警告');
      }
    }
  } else if (ports.world.dungeon[monster.y][monster.x]?.关联物品?.当被收集) {
    ports.world.dungeon[monster.y][monster.x]?.关联物品?.当被收集(monster);
  }

  if (monster.当前生命值 <= 0) return;
  if (cell.环境 === ports.data.environments.药水水域) {
    ports.effects.getPotionWaterEffect().call(void 0, monster, cell);
  }
}
