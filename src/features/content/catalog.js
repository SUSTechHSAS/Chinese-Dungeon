/** Build the editor/runtime catalog from explicit data and type-registry ports. */
export function getAvailableDefinitions(ports) {
  const 所有物品 = [];
  const 所有怪物 = [];
  const 已见物品名 = new Set();
  const 已见怪物类型 = new Set();

  const 物品池 = ports.data.创建物品池.call(void 0);
  for (const 物品类别 of Object.values(物品池)) {
    for (const 配置 of 物品类别) {
      try {
        const 实例 = new 配置.类({ 玩家放置: true });
        if (实例.名称 && !已见物品名.has(实例.名称)) {
          所有物品.push(配置);
          已见物品名.add(实例.名称);
        }
      } catch {}
    }
  }

  const 怪物池 = ports.data.创建怪物池.call(void 0);
  for (const 怪物类别 of Object.values(怪物池)) {
    for (const 配置 of 怪物类别) {
      try {
        const 实例 = new 配置.类({ 玩家放置: true });
        if (实例.类型 && !已见怪物类型.has(实例.类型)) {
          所有怪物.push(配置);
          已见怪物类型.add(实例.类型);
        }
      } catch {}
    }
  }

  const 特殊物品 = [
    { 类: ports.types.渔网陷阱, 品质: 1 },
    { 类: ports.types.蛛网, 品质: 1 },
    { 类: ports.types.荆棘丛, 品质: 1 },
    { 类: ports.types.火焰物品, 品质: 1 },
    { 类: ports.types.毒液物品, 品质: 1 },
    { 类: ports.types.旋风物品, 品质: 1 },
    { 类: ports.types.小书魔, 品质: 4 },
    { 类: ports.types.护卫植物, 品质: 2 },
    { 类: ports.types.远射植物, 品质: 3 },
    { 类: ports.types.能量草, 品质: 2 },
    { 类: ports.types.大师附魔卷轴, 品质: 5 },
    { 类: ports.types.泉水, 品质: 4 },
    { 类: ports.types.书架, 品质: 2 },
    { 类: ports.types.灵能盾牌, 品质: 3 },
    { 类: ports.types.配方卷轴, 品质: 2 },
    { 类: ports.types.国际象棋车, 品质: 1 },
    { 类: ports.types.国际象棋马, 品质: 1 },
    { 类: ports.types.国际象棋象, 品质: 1 },
    { 类: ports.types.中国象棋炮, 品质: 1 },
    { 类: ports.types.冲撞牛角, 品质: 5 },
    { 类: ports.types.魔法师法杖, 品质: 5 },
    { 类: ports.types.已放置的障碍物, 品质: 1 },
    { 类: ports.types.传送门, 品质: 5 },
    { 类: ports.types.隐形落石陷阱, 品质: 2 },
    { 类: ports.types.隐形地刺陷阱, 品质: 2 },
    { 类: ports.types.隐形毒气陷阱, 品质: 2 },
    { 类: ports.types.隐形失明陷阱, 品质: 3 },
    { 类: ports.types.召唤怪物陷阱, 品质: 3 },
    { 类: ports.types.烈焰触发陷阱, 品质: 4 },
    { 类: ports.types.隐形虫洞陷阱, 品质: 4 },
    { 类: ports.types.水桶, 品质: 1 },
    { 类: ports.types.血水桶, 品质: 1 },
    { 类: ports.types.药水桶, 品质: 1 },
    { 类: ports.types.冰桶, 品质: 1 },
    { 类: ports.types.岩浆桶, 品质: 1 },
    { 类: ports.types.黑曜石, 品质: 1 },
    { 类: ports.types.钥匙, 品质: 1 },
    { 类: ports.types.金币, 品质: 1 },
    { 类: ports.types.推箱子箱子, 品质: 1 },
    { 类: ports.types.推箱子目标, 品质: 1 },
    { 类: ports.types.赌徒, 品质: 3 },
    { 类: ports.types.佣兵契约, 品质: 4 },
    { 类: ports.types.自定义NPC, 品质: 5 },
    { 类: ports.types.木栅栏, 品质: 1 },
    { 类: ports.types.石栅栏, 品质: 2 },
    { 类: ports.types.铁栅栏, 品质: 3 },
  ];

  for (const 配置 of 特殊物品) {
    try {
      const 实例 = new 配置.类({});
      if (实例.名称 && !已见物品名.has(实例.名称)) {
        所有物品.push(配置);
        已见物品名.add(实例.名称);
      }
    } catch {}
  }

  const 特殊怪物 = [
    { 类: ports.types.大魔法师, 权重: 5, 最小层: 10 },
    { 类: ports.types.米诺陶, 权重: 5, 最小层: 5 },
    { 类: ports.types.远射陷阱, 权重: 12, 最小层: 5 },
    { 类: ports.types.小史莱姆怪物, 权重: 11, 最小层: 5 },
    { 类: ports.types.幽灵仆从, 权重: 11, 最小层: 5 },
    { 类: ports.types.旋风, 权重: 11, 最小层: 5 },
    { 类: ports.types.王座守护者, 权重: 1, 最小层: 15 },
    { 类: ports.types.幽灵怪物, 权重: 12, 最小层: 5 },
    { 类: ports.types.巡逻怪物, 权重: 10, 最小层: 5 },
    { 类: ports.types.同步怪物, 权重: 10, 最小层: 5 },
    { 类: ports.types.水怪, 权重: 10, 最小层: 5 },
  ];

  for (const 配置 of 特殊怪物) {
    try {
      const 实例 = new 配置.类({});
      if (实例.类型 && !已见怪物类型.has(实例.类型)) {
        所有怪物.push(配置);
        已见怪物类型.add(实例.类型);
      }
    } catch {}
  }

  return { items: 所有物品, monsters: 所有怪物 };
}
