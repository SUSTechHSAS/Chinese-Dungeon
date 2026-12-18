import { damageTargetPet, damageTargetPlayer } from './throne-guardian-skill-effects.js';
import {
  captureMonsterAreaTargets,
  isMonsterAreaPetTargetCurrent,
  selectMonsterAreaPorts,
} from './area-targets.js';

export function holyLightBarrage(actor, monster, ports) {
  ports = selectMonsterAreaPorts(actor, monster, ports);
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  const area = captureMonsterAreaTargets(actor, monster, 技能目标, ports),
    targets = area.index();
  monster.技能冷却剩余.圣光弹幕 = monster.技能冷却.圣光弹幕;
  const 弹幕数量 = 8;
  for (let i = 0; i < 弹幕数量; i++) {
    if (!area.current()) return true;
    const 角度 = (i / 弹幕数量) * Math.PI * 2;
    const dx = Math.cos(角度);
    const dy = Math.sin(角度);
    const 路径 = [];
    for (let j = 1; j <= 10; j++) {
      if (!area.current()) return true;
      const x = Math.round(monster.x + dx * j);
      const y = Math.round(monster.y + dy * j);
      if (
        x < 0 ||
        x >= ports.world.地牢大小 ||
        y < 0 ||
        y >= ports.world.地牢大小 ||
        ports.world.地牢[y]?.[x]?.背景类型 === ports.data.单元格类型.墙壁
      )
        break;
      路径.push({ x, y });
      for (const body of targets.bodiesAt(x, y)) {
        if (!body.current()) continue;
        damageTargetPlayer(actor, body, monster.攻击力 * 0.9, monster, ports);
        targets.invalidate();
      }
      for (const candidate of targets.petsAt(x, y)) {
        if (!isMonsterAreaPetTargetCurrent(candidate)) continue;
        damageTargetPet(candidate.owner.actor, candidate.pet, monster.攻击力 * 0.9, ports);
        targets.invalidate();
        if (area.current())
          ports.notifications.添加日志.call(void 0, `${candidate.pet.名称} 被圣光弹幕击中了！`, '警告');
      }
    }
    if (area.current()) ports.display.计划显示格子特效.call(void 0, 路径, 'FFD700', 20);
  }
  if (!area.current()) return true;
  ports.notifications.显示通知.call(void 0, '守护者释放了圣光弹幕！', '警告');
  return true;
}

export function spiralHolyLight(actor, monster, ports) {
  ports = selectMonsterAreaPorts(actor, monster, ports);
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  const area = captureMonsterAreaTargets(actor, monster, 技能目标, ports);
  monster.技能冷却剩余.螺旋圣光 = monster.技能冷却.螺旋圣光;
  const 圈数 = 5 + (monster.强化 ? 2 : 0);
  const 每圈粒子数 = 12;
  for (let i = 1; i <= 圈数; i++) {
    ports.scheduler.setTimeout.call(
      void 0,
      () => {
        if (!area.current()) return;
        const targets = area.index();
        const 路径 = [];
        for (let j = 0; j < 每圈粒子数; j++) {
          const 角度 = (j / 每圈粒子数) * Math.PI * 2 + i * 0.5;
          const x = Math.round(monster.x + i * Math.cos(角度));
          const y = Math.round(monster.y + i * Math.sin(角度));
          if (x >= 0 && x < ports.world.地牢大小 && y >= 0 && y < ports.world.地牢大小) {
            if (!路径.some((p) => p.x === x && p.y === y)) {
              路径.push({ x, y });
            }
          }
        }
        ports.display.计划显示格子特效.call(void 0, 路径, 'FFD700');
        for (const 点 of 路径) {
          if (!area.current()) return;
          for (const body of targets.bodiesAt(点.x, 点.y)) {
            if (!body.current()) continue;
            damageTargetPlayer(actor, body, monster.攻击力 * 0.8, monster, ports);
            targets.invalidate();
          }
          for (const candidate of targets.petsAt(点.x, 点.y)) {
            if (!isMonsterAreaPetTargetCurrent(candidate)) continue;
            damageTargetPet(candidate.owner.actor, candidate.pet, monster.攻击力 * 0.8, ports);
            targets.invalidate();
            if (area.current())
              ports.notifications.添加日志.call(void 0, `${candidate.pet.名称} 被螺旋圣光击中了！`, '警告');
          }
        }
      },
      i * 100,
    );
  }
  ports.notifications.显示通知.call(void 0, `${monster.类型}释放了螺旋圣光！`, '警告');
  return true;
}

export function crossJudgment(actor, monster, ports) {
  ports = selectMonsterAreaPorts(actor, monster, ports);
  const 技能目标 = ports.target.resolve(actor, monster);
  if (!技能目标) return false;
  const area = captureMonsterAreaTargets(actor, monster, 技能目标, ports),
    targets = area.index();
  monster.技能冷却剩余.十字审判 = monster.技能冷却.十字审判;
  const 弹道长度 = 7;
  const 爆炸长度 = 4;
  const 方向 = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  const 终点列表 = [];
  方向.forEach((dir) => {
    if (!area.current()) return;
    const 路径 = [];
    let 终点 = { x: monster.x, y: monster.y };
    for (let i = 1; i <= 弹道长度; i++) {
      const x = monster.x + dir[0] * i;
      const y = monster.y + dir[1] * i;
      if (
        x < 0 ||
        x >= ports.world.地牢大小 ||
        y < 0 ||
        y >= ports.world.地牢大小 ||
        ports.world.地牢[y]?.[x]?.背景类型 === ports.data.单元格类型.墙壁
      ) {
        break;
      }
      路径.push({ x, y });
      终点 = { x, y };
    }
    if (路径.length > 0) {
      终点列表.push(终点);
      ports.display.计划显示格子特效.call(void 0, 路径, '8A2BE2', 50);
      for (const body of targets.bodiesInPath(路径)) {
        if (!body.current()) continue;
        damageTargetPlayer(actor, body, monster.攻击力, monster, ports);
        targets.invalidate();
      }
      for (const candidate of targets.petsInPath(路径)) {
        if (!isMonsterAreaPetTargetCurrent(candidate)) continue;
        damageTargetPet(candidate.owner.actor, candidate.pet, monster.攻击力 * 0.9, ports);
        targets.invalidate();
        if (area.current())
          ports.notifications.添加日志.call(void 0, `${candidate.pet.名称} 被十字审判击中了！`, '警告');
      }
    }
  });
  if (!area.current()) return true;
  ports.scheduler.setTimeout.call(
    void 0,
    () => {
      if (!area.current()) return;
      const blastTargets = area.index();
      终点列表.forEach((终点) => {
        if (!area.current()) return;
        const 爆炸路径 = [];
        for (let i = -爆炸长度; i <= 爆炸长度; i++) {
          const x = 终点.x + i;
          const y = 终点.y;
          if (x >= 0 && x < ports.world.地牢大小) 爆炸路径.push({ x, y });
        }
        for (let i = -爆炸长度; i <= 爆炸长度; i++) {
          const x = 终点.x;
          const y = 终点.y + i;
          if (y >= 0 && y < ports.world.地牢大小 && i !== 0) 爆炸路径.push({ x, y });
        }
        ports.display.计划显示格子特效.call(void 0, 爆炸路径, 'E0B0FF');
        for (const body of blastTargets.bodiesInPath(爆炸路径)) {
          if (!body.current()) continue;
          damageTargetPlayer(actor, body, monster.攻击力 * 1.2, monster, ports);
          blastTargets.invalidate();
        }
        for (const candidate of blastTargets.petsInPath(爆炸路径)) {
          if (!isMonsterAreaPetTargetCurrent(candidate)) continue;
          damageTargetPet(candidate.owner.actor, candidate.pet, monster.攻击力 * 1.2, ports);
          blastTargets.invalidate();
          if (area.current())
            ports.notifications.添加日志.call(void 0, `${candidate.pet.名称} 被十字审判击中了！`, '警告');
        }
      });
    },
    弹道长度 * 50 + 100,
  );
  ports.notifications.显示通知.call(void 0, `${monster.类型}降下十字审判！`, '警告');
  return true;
}
