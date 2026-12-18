export function replaceMonsterDrop(target, selected, readKeyRoomId, ports) {
  if (selected === 'original') return;
  if (selected === 'null') {
    target.掉落物 = null;
    target.掉落概率 = 0;
    return;
  }
  const Item = ports.constructors[selected];
  if (Item) {
    let config = {};
    if (selected === '钥匙') {
      const roomId = readKeyRoomId();
      let color = 0;
      if (roomId !== -1) {
        const room = ports.world.上锁房间列表.find((entry) => entry.id === roomId);
        if (room) color = room.颜色索引 || 0;
      }
      config = { 对应门ID: roomId, 颜色索引: color, 地牢层数: -1 };
    }
    target.掉落物 = new Item(config);
  }
}

export function replaceChallengeRewards(target, names) {
  target.自定义数据.set(
    '自定义奖励',
    names.map((name) => ({ 类名: name, 配置: {} })),
  );
}

/** Only the chosen branch reads its value, after the content-type write. */
export function setJarContents(target, type, values) {
  target.自定义数据.set('内容物类型', type);
  if (type === '随机') {
    target.自定义数据.set('随机层数', parseInt(values.randomFloor, 10) || 999);
    target.自定义数据.delete('内容物类名');
  } else {
    target.自定义数据.set('内容物类名', values.className);
    target.自定义数据.delete('随机层数');
  }
}

export function updateRecipe(target, { inputs, outputClass, outputName, reinforced }, { effects, actor }) {
  if (inputs.length < 2 || !outputClass) {
    Reflect.apply(effects.getNotify(actor), undefined, ['配方至少需要2个输入物品和1个输出物品！', '错误']);
  } else {
    const recipe = {
      输入: inputs.sort(),
      输出类: outputClass,
      输出类名称: outputName,
      输出配置: { 强化: reinforced },
      说明: `${inputs.join(' + ')} = ${outputName}${reinforced ? '[强]' : ''}`,
    };
    target.自定义数据.set('recipe', recipe);
    target.名称 = `配方: ${outputName}`;
    target.效果描述 = `学习配方: ${recipe.说明}`;
    Reflect.apply(effects.getNotify(actor), undefined, ['自定义配方已保存！', '成功']);
  }
}

export function setEnchantment(target, functionName, ports) {
  const template = new ports.types.附魔卷轴({});
  const index = template.附魔池.findIndex((effect) => effect.name === functionName);
  if (index !== -1 && target instanceof ports.types.附魔卷轴) {
    target.附魔效果 = template.附魔池[index];
    target.当前附魔效果名 = template.效果名[index];
    target.效果描述 = '为装备附加' + template.效果名[index] + '(附魔等级由品质决定)';
    target.名称 = template.效果名[index] + '卷轴';
  }
}

export function resizeCentipede(target, value, { effects, actor }) {
  const length = parseInt(value);
  if (!isNaN(length) && length > 0 && length !== target.长度) {
    target?.身体部位?.forEach((part) => Reflect.apply(part.移除自身, part, [true]));
    target.长度 = length;
    target.身体部位 = [];
    Reflect.apply(target.初始化身体部位, target, []);
    Reflect.apply(effects.getNotify(actor), undefined, ['蜈蚣长度已更新。', '成功']);
  }
}

/** Saving any ordinary object historically regenerates all placed traders, in row-major order. */
export function regeneratePlacedTraders(ports) {
  for (let y = 0; y < ports.world.地牢大小; y++) {
    for (let x = 0; x < ports.world.地牢大小; x++) {
      const cell = ports.world.地牢[y][x];
      if (cell.关联物品 instanceof ports.types.神秘商人) {
        const trader = cell.关联物品;
        Reflect.apply(trader.生成库存, trader, [Math.max(cell.关联物品.自定义数据.get('商品层数'), 0)]);
      } else if (cell.关联物品 instanceof ports.types.探险家) {
        const trader = cell.关联物品;
        Reflect.apply(trader.生成收购需求, trader, [cell.关联物品.自定义数据.get('需求层数')]);
      }
    }
  }
}

/** Compatibility: v1535 resets the edited monster but learns on the opener's `this`, not that monster. */
export function regenerateLegacyMonsterSkills(target, legacyReceiver, ports) {
  const { effects, actor } = ports;
  target.技能池 = [];
  Object.values(ports.data.怪物技能池).forEach((skill) => {
    if (Reflect.apply(effects.getLegacyThis(actor), undefined, [legacyReceiver]).等级 >= skill.最低等级) {
      const base = skill.学习概率 || 0.1;
      const bonus =
        (Reflect.apply(effects.getLegacyThis(actor), undefined, [legacyReceiver]).等级 - skill.最低等级) *
        0.05;
      const chance = Math.min(1.0, base + bonus);
      if (Reflect.apply(effects.getRandom(actor), undefined, []) < chance)
        Reflect.apply(effects.getLegacyThis(actor), undefined, [legacyReceiver]).技能池.push(skill);
    }
  });
}
