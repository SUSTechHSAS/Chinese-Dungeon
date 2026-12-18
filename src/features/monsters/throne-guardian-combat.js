import { shuffleInPlace } from '../../core/shuffle.js';
import { damageTargetPet, damageTargetPlayer } from './throne-guardian-skill-effects.js';
import {
  captureMonsterAreaTargets,
  isMonsterAreaPetTargetCurrent,
  selectMonsterAreaPorts,
} from './area-targets.js';

export function collapseThrone(actor, monster, ports) {
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  ports.notifications.显示通知.call(void 0, '王座的力量正在崩溃，整个大厅都在颤抖！', '错误', true);
  const 房间ID = ports.world.房间地图[monster.y][monster.x];
  if (房间ID === -1) return;

  const 房间 = ports.world.房间列表[房间ID];
  const 中心X = 房间.x + Math.floor(房间.w / 2);
  const 中心Y = 房间.y + Math.floor(房间.h / 2);
  const 内圈半径 = 房间.w * 0.45;

  const 安全位置列表 = [];
  for (let y = 房间.y; y < 房间.y + 房间.h; y++) {
    for (let x = 房间.x; x < 房间.x + 房间.w; x++) {
      const 距离中心 = Math.sqrt(Math.pow(x - 中心X, 2) + Math.pow(y - 中心Y, 2));
      if (距离中心 <= 内圈半径 && ports.placement.位置是否可用.call(void 0, x, y, false)) {
        安全位置列表.push({ x, y });
      }
    }
  }

  if (安全位置列表.length < 2) {
    ports.diagnostics.console.error('王座崩坏失败：内圈没有足够的安全位置放置玩家和首领！');
    monster.领域脉冲(actor);
    return;
  }

  shuffleInPlace(安全位置列表, () => ports.random.prng.call(void 0));

  const 玩家新位置 = 安全位置列表.pop();
  const 首领新位置 = 安全位置列表.pop();

  for (let y = 房间.y; y < 房间.y + 房间.h; y++) {
    for (let x = 房间.x; x < 房间.x + 房间.w; x++) {
      const 距离中心 = Math.sqrt(Math.pow(x - 中心X, 2) + Math.pow(y - 中心Y, 2));
      if (距离中心 > 内圈半径) {
        ports.placement.重置单元格.call(void 0, x, y);
      } else {
        const 单元格 = ports.world.地牢[y]?.[x];
        if (单元格 && 单元格.背景类型 === ports.data.单元格类型.墙壁) {
          单元格.背景类型 = ports.data.单元格类型.房间;
        }
      }
    }
  }

  ports.player.setPosition(actor, 技能目标.actor, 玩家新位置.x, 玩家新位置.y);
  // Other players in the hall (application/world-actors.js) would be walled in by the reset ring:
  // they move into the inner circle as well, and the new walls keep clear of every player.
  const 其他玩家位置 = collapseOtherPlayers(actor, 技能目标.actor, ports, 房间, 安全位置列表, (x, y) => {
    const 距离中心 = Math.sqrt(Math.pow(x - 中心X, 2) + Math.pow(y - 中心Y, 2));
    return 距离中心 <= 内圈半径 && !(x === 首领新位置.x && y === 首领新位置.y);
  });

  monster.恢复背景类型();
  monster.x = 首领新位置.x;
  monster.y = 首领新位置.y;
  monster.保存新位置类型(monster.x, monster.y);
  ports.world.地牢[monster.y][monster.x].类型 = ports.data.单元格类型.怪物;
  ports.world.地牢[monster.y][monster.x].关联怪物 = monster;

  const 墙壁候选位置 = 安全位置列表.filter(
    (位置) => !其他玩家位置.some((玩家) => 玩家.x === 位置.x && 玩家.y === 位置.y),
  );
  shuffleInPlace(墙壁候选位置, () => ports.random.prng.call(void 0));
  const 尝试放置墙壁数量 = Math.floor(墙壁候选位置.length * 0.25);

  for (let i = 0; i < 尝试放置墙壁数量 && i < 墙壁候选位置.length; i++) {
    const 位置 = 墙壁候选位置[i];
    const 单元格 = ports.world.地牢[位置.y]?.[位置.x];

    if (!单元格) continue;

    单元格.背景类型 = ports.data.单元格类型.墙壁;

    const 连通路径 = ports.pathfinding.广度优先搜索路径.call(
      void 0,
      玩家新位置.x,
      玩家新位置.y,
      首领新位置.x,
      首领新位置.y,
      999,
      true,
    );

    if (
      连通路径.length === 0 ||
      其他玩家位置.some(
        (玩家) =>
          ports.pathfinding.广度优先搜索路径.call(
            void 0,
            玩家.x,
            玩家.y,
            首领新位置.x,
            首领新位置.y,
            999,
            true,
          ).length === 0,
      )
    ) {
      单元格.背景类型 = ports.data.单元格类型.房间;
    }
  }

  ports.rooms.生成墙壁.call(void 0);

  ports.camera.更新视口.call(void 0);
  ports.renderer.绘制.call(void 0);
}

/**
 * Players other than the collapse's target: one standing in the hall outside the inner circle (or
 * where the target or boss now stands) takes the next safe cell. Returns where they all stand.
 * Without the bodies capability (one player) there is nobody to move.
 */
function collapseOtherPlayers(actor, target, ports, 房间, 安全位置列表, keepsCell) {
  const 位置列表 = [];
  const taken = (x, y) =>
    (x === target.position.x && y === target.position.y) ||
    位置列表.some((位置) => 位置.x === x && 位置.y === y);
  for (const body of ports.player.otherBodies?.(actor, target) ?? []) {
    const { x, y } = body.position;
    if (x < 房间.x || x >= 房间.x + 房间.w || y < 房间.y || y >= 房间.y + 房间.h) continue;
    if (!keepsCell(x, y) || taken(x, y)) {
      let 新位置 = 安全位置列表.pop();
      while (新位置 && taken(新位置.x, 新位置.y)) 新位置 = 安全位置列表.pop();
      if (!新位置) continue;
      (ports.player.relocateCollapseBody ?? ports.player.setPosition)(actor, body, 新位置.x, 新位置.y);
    }
    位置列表.push({ x: body.position.x, y: body.position.y });
  }
  return 位置列表;
}

export function tripleThroneStrike(actor, monster, ports) {
  ports = selectMonsterAreaPorts(actor, monster, ports);
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  const area = captureMonsterAreaTargets(actor, monster, 技能目标, ports);
  const aimCurrent = ports.target.captureActor?.(技能目标.actor) ?? (() => true);
  let aim = { x: 技能目标.position.x, y: 技能目标.position.y };
  monster.技能冷却剩余.三连重劈 = monster.技能冷却.三连重劈;
  const 攻击序列 = [
    { 范围: 3, 延时: 0 },
    { 范围: 6, 延时: 300 },
    { 范围: 12, 延时: 600 },
  ];
  攻击序列.forEach((攻击, index) => {
    ports.scheduler.setTimeout.call(
      void 0,
      () => {
        if (!area.current()) return;
        if (aimCurrent()) aim = { x: 技能目标.position.x, y: 技能目标.position.y };
        const targets = area.index();
        const 攻击路径 = ports.pathfinding.获取直线路径
          .call(void 0, monster.x, monster.y, aim.x, aim.y)
          .slice(1, 攻击.范围 + 1);
        ports.display.计划显示格子特效.call(void 0, 攻击路径, 'FFA500');
        攻击路径.forEach((node) => {
          if (!area.current()) return;
          for (const body of targets.bodiesAt(node.x, node.y)) {
            if (!body.current()) continue;
            damageTargetPlayer(actor, body, monster.攻击力 * (0.8 + index * 0.2), monster, ports);
            targets.invalidate();
          }
          for (const candidate of targets.petsAt(node.x, node.y)) {
            if (!isMonsterAreaPetTargetCurrent(candidate)) continue;
            damageTargetPet(
              candidate.owner.actor,
              candidate.pet,
              monster.攻击力 * (0.8 + index * 0.2),
              ports,
            );
            targets.invalidate();
            if (area.current())
              ports.notifications.添加日志.call(void 0, `${candidate.pet.名称} 被三连重劈击中了！`, '警告');
          }
        });
      },
      攻击.延时,
    );
  });
  return true;
}

export function thronePulse(actor, monster, ports) {
  ports = selectMonsterAreaPorts(actor, monster, ports);
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  const area = captureMonsterAreaTargets(actor, monster, 技能目标, ports);
  monster.技能冷却剩余.领域脉冲 = monster.技能冷却.领域脉冲;
  const 最大半径 = 15;
  for (let 半径 = 1; 半径 <= 最大半径; 半径++) {
    ports.scheduler.setTimeout.call(
      void 0,
      () => {
        if (!area.current()) return;
        const targets = area.index();
        const 环形格子 = [];
        for (let dx = -半径; dx <= 半径; dx++) {
          for (let dy = -半径; dy <= 半径; dy++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) === 半径) {
              const x = monster.x + dx;
              const y = monster.y + dy;
              if (x >= 0 && x < ports.world.地牢大小 && y >= 0 && y < ports.world.地牢大小) {
                环形格子.push({ x, y });
              }
            }
          }
        }
        ports.display.计划显示格子特效.call(void 0, 环形格子, '8A2BE2', 0);
        const victims = 环形格子.flatMap((cell) => targets.bodiesAt(cell.x, cell.y));
        for (const victim of victims) {
          if (
            !victim.current() ||
            !环形格子.some((cell) => cell.x === victim.position.x && cell.y === victim.position.y)
          )
            continue;
          damageTargetPlayer(actor, victim, monster.攻击力 * 1.2, monster, ports);
          targets.invalidate();
          if (!area.current()) return;
          if (!victim.current()) continue;
          let 方向DX, 方向DY;
          if (victim.position.x === monster.x && victim.position.y === monster.y) {
            const 随机方向 = [
              { dx: 0, dy: 1 },
              { dx: 0, dy: -1 },
              { dx: 1, dy: 0 },
              { dx: -1, dy: 0 },
            ][Math.floor(ports.random.prng.call(void 0) * 4)];
            方向DX = 随机方向.dx;
            方向DY = 随机方向.dy;
          } else {
            方向DX = victim.position.x - monster.x;
            方向DY = victim.position.y - monster.y;
          }
          // The method takes the actor first; passing it last made 三连重劈 throw on its knockback.
          const { x: 最终X, y: 最终Y } = ports.player.calculateKnockback
            ? ports.player.calculateKnockback(
                actor,
                victim.actor,
                victim.position.x,
                victim.position.y,
                方向DX,
                方向DY,
              )
            : monster.计算最大玩家击退位置(actor, victim.position.x, victim.position.y, 方向DX, 方向DY);
          if (!area.current()) return;
          if (!victim.current()) continue;
          if (最终X !== victim.position.x || 最终Y !== victim.position.y) {
            const 旧玩家X = victim.position.x,
              旧玩家Y = victim.position.y;
            ports.player.setPosition(actor, victim.actor, 最终X, 最终Y);
            const landPlayer = ports.effects.getPlayerLanding(actor);
            Reflect.apply(landPlayer, undefined, [旧玩家X, 旧玩家Y, 最终X, 最终Y, victim.actor]);
            if (!area.current()) return;
            if (!victim.current()) continue;
            ports.camera.更新视口.call(void 0);
            // Said to the local player; another player's own client shows its own.
            if (ports.effects.notifyKnockback) ports.effects.notifyKnockback(actor, victim.actor);
            else if (victim.actor === actor)
              ports.notifications.显示通知.call(void 0, '你被强大的冲击波猛烈推开！', '警告');
            ports.renderer.绘制.call(void 0);
          }
        }
      },
      半径 * 70,
    );
  }
  return true;
}

export function chaosTouch(actor, monster, ports) {
  ports = selectMonsterAreaPorts(actor, monster, ports);
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  const area = captureMonsterAreaTargets(actor, monster, 技能目标, ports),
    targets = area.index();
  monster.技能冷却剩余.攻击冷却 = 1;
  const 攻击路径 = ports.pathfinding.获取直线路径.call(
    void 0,
    monster.x,
    monster.y,
    技能目标.position.x,
    技能目标.position.y,
  );
  if (攻击路径.length > 1) {
    ports.display.计划显示格子特效.call(void 0, 攻击路径.slice(1), '9932CC');
    // The original skill settles bodies first, then pets in owner/list order, not path order.
    for (const body of targets.bodiesInPath(攻击路径)) {
      if (!body.current()) continue;
      damageTargetPlayer(actor, body, monster.攻击力 * 0.7, monster, ports);
      targets.invalidate();
    }
    for (const candidate of targets.petsInPath(攻击路径)) {
      if (!isMonsterAreaPetTargetCurrent(candidate)) continue;
      damageTargetPet(candidate.owner.actor, candidate.pet, monster.攻击力 * 0.7, ports);
      targets.invalidate();
      if (area.current())
        ports.notifications.添加日志.call(void 0, `${candidate.pet.名称} 被混沌之触击中了！`, '警告');
    }
    return true;
  }
  return false;
}
