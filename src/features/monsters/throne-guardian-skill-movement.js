import { damageTargetPet, damageTargetPlayer } from './throne-guardian-skill-effects.js';
import {
  captureMonsterAreaTargets,
  isMonsterAreaPetTargetCurrent,
  selectMonsterAreaPorts,
} from './area-targets.js';

export function throneGuardianCharge(actor, monster, ports) {
  ports = selectMonsterAreaPorts(actor, monster, ports);
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  const area = captureMonsterAreaTargets(actor, monster, 技能目标, ports),
    targets = area.index();
  monster.技能冷却剩余.王权冲锋 = monster.技能冷却.王权冲锋;
  const 冲锋路径原始 = ports.pathfinding.获取直线路径.call(
    void 0,
    monster.x,
    monster.y,
    技能目标.position.x,
    技能目标.position.y,
  );
  if (冲锋路径原始.length < 2) return monster.三连重劈(actor);
  const 实际路径 = [];
  let 最后有效点 = { x: monster.x, y: monster.y };
  for (const 节点 of 冲锋路径原始.slice(1)) {
    const 单元格 = ports.world.地牢[节点.y]?.[节点.x];
    if (
      !单元格 ||
      单元格.背景类型 === ports.data.单元格类型.墙壁 ||
      (单元格.关联物品 && 单元格.关联物品.阻碍怪物) ||
      !ports.placement.位置是否可用.call(void 0, 节点.x, 节点.y, false)
    ) {
      break;
    }
    实际路径.push(节点);
    最后有效点 = 节点;
  }
  if (实际路径.length === 0) return monster.三连重劈(actor);
  ports.display.计划显示格子特效.call(void 0, 实际路径, 'FF4500');
  实际路径.forEach((节点) => {
    if (!area.current()) return;
    for (const body of targets.bodiesAt(节点.x, 节点.y)) {
      if (!body.current()) continue;
      damageTargetPlayer(actor, body, monster.攻击力 * 1.5, monster, ports);
      targets.invalidate();
    }
    for (const candidate of targets.petsAt(节点.x, 节点.y)) {
      if (!isMonsterAreaPetTargetCurrent(candidate)) continue;
      damageTargetPet(candidate.owner.actor, candidate.pet, monster.攻击力 * 1.5, ports);
      targets.invalidate();
      if (area.current())
        ports.notifications.添加日志.call(void 0, `${candidate.pet.名称} 被王权冲锋击中了！`, '警告');
    }

    if (!area.current()) return;
    const 单元格 = ports.world.地牢[节点.y]?.[节点.x];
    if (单元格?.关联物品 && 单元格.关联物品 !== monster) {
      if (
        !(
          [ports.data.单元格类型.楼梯下楼, ports.data.单元格类型.楼梯上楼].includes(单元格.类型) ||
          单元格.关联物品 instanceof ports.types.挑战石碑
        )
      ) {
        ports.notifications.添加日志.call(void 0, `${单元格.关联物品.名称} 被冲锋摧毁了！`, '警告');
        单元格.关联物品.移除自身?.();
        if (!area.current()) return;
        单元格.关联物品 = null;
        if (单元格.类型 === ports.data.单元格类型.物品) 单元格.类型 = null;
      }
    }
  });
  if (!area.current()) return true;
  const 旧X = monster.x,
    旧Y = monster.y;
  monster.恢复背景类型();
  monster.x = 最后有效点.x;
  monster.y = 最后有效点.y;
  monster.保存新位置类型(最后有效点.x, 最后有效点.y);
  ports.world.地牢[最后有效点.y][最后有效点.x].类型 = ports.data.单元格类型.怪物;
  ports.world.地牢[最后有效点.y][最后有效点.x].关联怪物 = monster;
  return true;
}

export function riftJump(actor, monster, ports) {
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  monster.技能冷却剩余.裂隙跳跃 = monster.技能冷却.裂隙跳跃;
  const 旧X = monster.x,
    旧Y = monster.y;
  const 房间ID = ports.world.房间地图[monster.y][monster.x];
  if (房间ID === -1) return false;

  const 房间 = ports.world.房间列表[房间ID];
  let 目标X, 目标Y;
  let 尝试次数 = 0;
  let 放置成功 = false;

  while (尝试次数 < 100 && !放置成功) {
    目标X = 房间.x + Math.floor(ports.random.prng.call(void 0) * 房间.w);
    目标Y = 房间.y + Math.floor(ports.random.prng.call(void 0) * 房间.h);
    if (
      (ports.placement.怪物位置是否可用 ?? ports.placement.位置是否可用).call(void 0, 目标X, 目标Y, false) &&
      ports.pathfinding.广度优先搜索路径.call(
        void 0,
        技能目标.position.x,
        技能目标.position.y,
        目标X,
        目标Y,
        999,
      )
    ) {
      放置成功 = true;
    }
    尝试次数++;
  }

  if (!放置成功) return false;

  monster.恢复背景类型();
  ports.world.怪物动画状态.set(monster, {
    旧逻辑X: monster.x,
    旧逻辑Y: monster.y,
    目标逻辑X: 目标X,
    目标逻辑Y: 目标Y,
    视觉X: monster.x,
    视觉Y: monster.y,
    动画开始时间: ports.scheduler.now(),
    正在动画: true,
  });
  monster.x = 目标X;
  monster.y = 目标Y;
  monster.保存新位置类型(目标X, 目标Y);
  ports.world.地牢[目标Y][目标X].类型 = ports.data.单元格类型.怪物;
  ports.world.地牢[目标Y][目标X].关联怪物 = monster;
  ports.display.计划显示格子特效.call(
    void 0,
    [
      { x: 旧X, y: 旧Y },
      { x: 目标X, y: 目标Y },
    ],
    '8A2BE2',
  );
  monster.混沌之触(actor);
  return true;
}

export function calculateThroneKnockback(actor, monster, ports, 起始X, 起始Y, 方向DX, 方向DY) {
  let 最终X = 起始X;
  let 最终Y = 起始Y;
  let 步进X = Math.sign(方向DX) || 0;
  let 步进Y = Math.sign(方向DY) || 0;
  if (步进X === 0 && 步进Y === 0) {
    if (Math.abs(方向DX) > Math.abs(方向DY)) 步进X = Math.sign(方向DX) || 1;
    else 步进Y = Math.sign(方向DY) || 1;
  }
  for (let i = 1; i < ports.world.地牢大小; i++) {
    const 下一步X = 最终X + 步进X;
    const 下一步Y = 最终Y + 步进Y;
    if (ports.movement.检查移动可行性.call(void 0, 最终X, 最终Y, 下一步X, 下一步Y)) {
      最终X = 下一步X;
      最终Y = 下一步Y;
    } else {
      break;
    }
  }
  return { x: 最终X, y: 最终Y };
}
