import { selectMonsterAreaPorts } from './area-targets.js';
import { installChaosRiftCountdown } from './chaos-rift-lifecycle.js';

export function becomeChaosAvatar(actor, monster, ports) {
  const 房间ID = ports.world.房间地图[monster.y][monster.x];
  if (房间ID === -1) return;
  const 房间 = ports.world.房间列表[房间ID];
  for (let y = 房间.y; y < 房间.y + 房间.h; y++) {
    for (let x = 房间.x; x < 房间.x + 房间.w; x++) {
      const 单元格 = ports.world.地牢[y]?.[x];
      if (单元格 && 单元格.背景类型 === ports.data.单元格类型.墙壁 && !单元格.是否强制墙壁) {
        单元格.背景类型 = ports.data.单元格类型.房间;
      }
      if (
        单元格?.关联物品 &&
        (单元格.关联物品 instanceof ports.types.火焰物品 || 单元格.关联物品 instanceof ports.types.毒液物品)
      ) {
        单元格.关联物品.移除自身();
      }
    }
  }
  ports.rooms.生成墙壁.call(void 0);
}

export function chaosStorm(actor, monster, ports) {
  ports = selectMonsterAreaPorts(actor, monster, ports);
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  monster.技能冷却剩余.混沌风暴 = monster.技能冷却.混沌风暴;
  monster.攻击冷却剩余 = 3;
  const 陨石数量 = 8 + (monster.强化 ? 4 : 0);
  const 冲击半径 = 2;
  const 玩家区域半径 = 6;
  for (let i = 0; i < 陨石数量; i++) {
    ports.scheduler.setTimeout.call(
      void 0,
      () => {
        const 目标X =
          技能目标.position.x + Math.floor((ports.random.prng.call(void 0) - 0.5) * 玩家区域半径 * 2);
        const 目标Y =
          技能目标.position.y + Math.floor((ports.random.prng.call(void 0) - 0.5) * 玩家区域半径 * 2);
        const 陨石冲击实例 = new ports.types.炸弹({
          能否拾起: false,
          爆炸范围: 冲击半径,
          伤害: monster.攻击力 * 1.8,
          来源: 'boss',
        });
        陨石冲击实例.x = 目标X;
        陨石冲击实例.y = 目标Y;
        const 冲击格子 = 陨石冲击实例.计算爆炸范围();
        ports.display.计划显示格子特效.call(void 0, 冲击格子, 'FF4500', 0);
        ports.scheduler.setTimeout.call(
          void 0,
          () => {
            if (ports.effects?.triggerMeteor) ports.effects.triggerMeteor(陨石冲击实例);
            else 陨石冲击实例.触发爆炸();
          },
          600,
        );
      },
      i * 150,
    );
  }
  ports.notifications.显示通知.call(void 0, '混沌风暴来袭！', '错误');
  return true;
}

export function endlessEcho(actor, monster, ports) {
  monster.技能冷却剩余.无尽回响 = monster.技能冷却.无尽回响;
  const 旧X = monster.x,
    旧Y = monster.y;
  if (monster.裂隙跳跃(actor)) {
    const 路径 = ports.pathfinding.获取直线路径.call(void 0, 旧X, 旧Y, monster.x, monster.y);
    路径.forEach((node) => {
      if (ports.placement.位置是否可用.call(void 0, node.x, node.y, false)) {
        ports.placement.放置物品到单元格.call(
          void 0,
          new ports.types.火焰物品({ 倒计时: 3, 火焰强度: 5 }),
          node.x,
          node.y,
        );
      }
    });
    return true;
  }
  return false;
}

export function createChaosRifts(actor, monster, ports) {
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  monster.技能冷却剩余.生成混沌裂隙 = monster.技能冷却.生成混沌裂隙;
  const 房间ID = ports.world.房间地图[monster.y][monster.x];
  if (房间ID === -1) return false;
  const riftCount = 6 + (monster.强化 ? 2 : 0);
  const radius = 5;
  for (let i = 0; i < riftCount; i++) {
    const angle = (i / riftCount) * Math.PI * 2;
    const x = Math.round(技能目标.position.x + Math.cos(angle) * radius);
    const y = Math.round(技能目标.position.y + Math.sin(angle) * radius);
    if (ports.placement.位置是否可用.call(void 0, x, y, false)) {
      const 裂隙 = new ports.types.远射陷阱({
        x: x,
        y: y,
        房间ID: 房间ID,
        强化: monster.强化,
        基础生命值: 1,
        攻击冷却: 1,
        掉落概率: 0,
      });
      裂隙.状态 = ports.data.怪物状态.活跃;
      if (ports.rifts?.arm) ports.rifts.arm(裂隙);
      else
        installChaosRiftCountdown(裂隙, {
          getWorld: () => ports.world,
          floor: ports.world.当前层数,
          dungeon: ports.world.地牢,
        });
      ports.world.所有计时器.push(裂隙);
      ports.placement.放置怪物到单元格.call(void 0, 裂隙, x, y);
      ports.display.计划显示格子特效.call(void 0, [{ x, y }], '4B0082');
    }
  }
  ports.notifications.显示通知.call(void 0, '混沌裂隙被撕开！', '警告');
  return true;
}
