import { shuffleInPlace } from '../../core/shuffle.js';
export function summonRoyalGuards(actor, monster, ports) {
  monster.技能冷却剩余.召唤皇家卫队 = monster.技能冷却.召唤皇家卫队;
  const 召唤数量 = 2 - monster.皇家守卫列表.filter((g) => g.当前生命值 > 0).length;
  let 成功召唤数 = 0;
  for (let i = 0; i < 召唤数量; i++) {
    const 放置位置 = ports.generation.寻找可放置位置.call(void 0, monster.x, monster.y);
    if (放置位置) {
      const 新宿卫 = new ports.types.皇家守卫({ 状态: ports.data.怪物状态.活跃 });
      if (ports.world.所有怪物.length <= 15) {
        if (ports.placement.放置怪物到单元格.call(void 0, 新宿卫, 放置位置.x, 放置位置.y)) {
          monster.皇家守卫列表.push(新宿卫);
          成功召唤数++;
        }
      }
    }
  }
  if (成功召唤数 > 0) {
    ports.notifications.显示通知.call(void 0, `${monster.类型} 召唤了 ${成功召唤数} 名皇家守卫！`, '警告');
  }
  return true;
}

export function summonChaosEchoes(actor, monster, ports) {
  monster.技能冷却剩余.召唤混沌回响 = monster.技能冷却.召唤混沌回响;
  const 召唤数量 = 2 + (monster.强化 ? 1 : 0);
  let 成功召唤数 = 0;
  const 怪物池选择 = ports.world.怪物池.上锁房间.filter(
    (m) =>
      !['大魔法师', '米诺陶', '皇家守卫', '复活怪物', '萨满怪物', '巨人怪物', '蜈蚣怪物'].includes(m.类.name),
  );
  for (let i = 0; i < 召唤数量; i++) {
    const 选中配置 = 怪物池选择[Math.floor(ports.random.prng.call(void 0) * 怪物池选择.length)];

    if (ports.world.所有怪物.length <= 15) {
      const 新怪物 = new 选中配置.类({ 强化: true, 状态: ports.data.怪物状态.活跃 });
      if (
        ports.placement.放置怪物到房间.call(
          void 0,
          新怪物,
          ports.world.房间列表[ports.world.房间地图[monster.y][monster.x]],
        )
      ) {
        成功召唤数++;
      }
    }
  }

  return true;
}

export function spectralBarrage(actor, monster, ports) {
  monster.技能冷却剩余.幽魂弹幕 = monster.技能冷却.幽魂弹幕;
  const 幽魂数量 = 3 + (monster.强化 ? 2 : 0);
  const 方向列表 = [
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
  ];
  for (let i = 0; i < 幽魂数量; i++) {
    const 方向 = 方向列表[i % 方向列表.length];
    const 生成位置 = { x: monster.x + 方向[0], y: monster.y + 方向[1] };
    if (ports.placement.位置是否可用.call(void 0, 生成位置.x, 生成位置.y, false)) {
      const 幽魂实例 = new ports.types.移动弹幕({ 强化: monster.强化 });
      ports.placement.放置怪物到单元格.call(void 0, 幽魂实例, 生成位置.x, 生成位置.y);
    }
  }
  return true;
}

export function summonTombstones(actor, monster, ports) {
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  monster.技能冷却剩余.墓碑召唤 = monster.技能冷却.墓碑召唤;
  monster.无敌 = true;
  monster.激活的墓碑列表 = [];
  monster.无敌次数++;
  const 墓碑数量 = 3;
  const 房间 = ports.world.房间列表[ports.world.房间地图[monster.y][monster.x]];
  if (!房间) return false;

  // All candidates share a source and unchanged topology. Walk it once, not once per room cell.
  const reachable = new Set(
    ports.pathfinding.reachable(技能目标.position.x, 技能目标.position.y, 999).map(({ x, y }) => `${x},${y}`),
  );
  const 可用位置 = [];
  for (let y = 房间.y; y < 房间.y + 房间.h; y++) {
    for (let x = 房间.x; x < 房间.x + 房间.w; x++) {
      if (ports.placement.位置是否可用.call(void 0, x, y, false) && reachable.has(`${x},${y}`)) {
        可用位置.push({ x, y });
      }
    }
  }
  shuffleInPlace(可用位置, () => ports.random.prng.call(void 0));

  for (let i = 0; i < Math.min(墓碑数量, 可用位置.length); i++) {
    const 放置位置 = 可用位置[i];
    const 墓碑实例 = new ports.types.墓碑({ 守护者: monster, 强化: monster.强化 });
    ports.placement.放置怪物到单元格.call(void 0, 墓碑实例, 放置位置.x, 放置位置.y);
    monster.激活的墓碑列表.push(墓碑实例);
  }
  ports.notifications.显示通知.call(void 0, '守护者召唤了不详的墓碑，它现在无敌了！', '错误', true);
  return true;
}
