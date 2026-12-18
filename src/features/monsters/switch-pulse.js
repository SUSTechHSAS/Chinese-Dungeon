import {
  blocksAction,
  invokeMonsterAttack,
  invokeMonsterTargetSelection,
  runControlledTurn,
} from './actions.js';

function invokePulseMonsterAttack(actor, ports, monster) {
  if (
    monster instanceof ports.types.巡逻怪物 ||
    monster instanceof ports.types.王座守护者 ||
    monster instanceof ports.types.盗贼怪物
  ) {
    return Reflect.apply(monster.尝试攻击, monster, [actor]);
  }
  return invokeMonsterAttack(ports, monster);
}

export function runSwitchPulseMonsterActions(actor, monsters, ports) {
  const playerWearsStealthBoots =
    !ports.target &&
    ports.player.getActiveEquipment(actor).some((item) => item instanceof ports.types.潜行靴子);

  for (const monster of monsters) {
    if (monster.状态 !== ports.data.怪物状态.活跃 || monster.当前生命值 <= 0) continue;
    if (ports.isCurrent?.(monster) === false) continue;
    if (ports.world.dungeon[monster.y]?.[monster.x]?.关联物品 instanceof ports.types.传送带) continue;

    const originalMovementDistance = monster.基础移动距离;
    const status = ports.world.monsterStatuses.get(monster);
    if (blocksAction(status)) {
      runControlledTurn(ports, monster, status, ports.world.monsterStatuses);
      continue;
    }
    status?.更新状态();
    if (ports.isCurrent?.(monster) === false || monster.当前生命值 <= 0) continue;

    if (monster instanceof ports.types.同步怪物 || monster instanceof ports.types.巡逻怪物) {
      if (monster instanceof ports.types.同步怪物 && ports.target) {
        const target = invokeMonsterTargetSelection(ports, monster);
        if (!target || ports.isCurrent?.(monster) === false || ports.target.current(target) === false)
          continue;
        monster.目标 = target;
      }
      monster.尝试移动(actor);
      if (
        ports.isCurrent?.(monster) === false ||
        monster.当前生命值 <= 0 ||
        blocksAction(ports.world.monsterStatuses.get(monster))
      )
        continue;
      monster.目标 = invokeMonsterTargetSelection(ports, monster);
      if (
        !monster.目标 ||
        ports.isCurrent?.(monster) === false ||
        ports.target?.current(monster.目标) === false
      )
        continue;
      invokePulseMonsterAttack(actor, ports, monster);
      continue;
    }
    try {
      let target;
      const targetSelectedByTracking = Boolean(monster.始终追踪玩家 && ports.target);
      if (monster.始终追踪玩家) {
        if (ports.target)
          target = ports.target.track(monster, () => invokeMonsterTargetSelection(ports, monster));
        else monster.追踪玩家(actor);
      }
      if (ports.isCurrent?.(monster) === false) continue;
      if (!targetSelectedByTracking) target = invokeMonsterTargetSelection(ports, monster);
      if (!target || ports.isCurrent?.(monster) === false || ports.target?.current(target) === false)
        continue;
      monster.目标 = target;
      const { x, y } = target;
      const hidden = () =>
        ports.target
          ? ports.target.hidden(monster.目标)
          : actor.statuses.some((entry) => entry.类型 === '隐身');

      let canTrack = true;
      const stealth = ports.target
        ? ports.target.stealth(target)
        : playerWearsStealthBoots && target === actor.position;
      if (stealth && status?.类型 !== '魅惑') {
        canTrack = Reflect.apply(ports.effects.getFastLineCheck(actor), undefined, [
          monster.x,
          monster.y,
          x,
          y,
          monster.跟踪距离,
        ]);
      }
      if (ports.isCurrent?.(monster) === false || ports.target?.current(target) === false) continue;
      const manhattanDistance = Math.abs(monster.x - x) + Math.abs(monster.y - y);
      if (canTrack && manhattanDistance <= monster.跟踪距离) monster.目标路径 = monster.计算路径(x, y);
      else monster.目标路径 = null;

      if (monster.目标路径) {
        ports.prepareTargetPath?.(monster, target);
        if (ports.isCurrent?.(monster) === false || ports.target?.current(target) === false) continue;
        const actionCount = monster.本回合行动次数 || 1;
        for (let i = 0; i < actionCount; i++) {
          if (!monster.目标路径 || blocksAction(ports.world.monsterStatuses.get(monster))) break;
          if (
            ports.isCurrent?.(monster) === false ||
            !monster.目标 ||
            ports.target?.current(monster.目标) === false
          )
            break;
          if (
            monster.目标路径.length > 0 &&
            !(monster.目标路径.length > 1 && hidden() && status?.类型 !== '魅惑')
          ) {
            if (status?.类型 !== '魅惑') monster.追击玩家中 = true;
            monster.尝试移动(actor);
          } else monster.追击玩家中 = false;
          if (
            ports.isCurrent?.(monster) === false ||
            monster.当前生命值 <= 0 ||
            blocksAction(ports.world.monsterStatuses.get(monster)) ||
            !monster.目标 ||
            ports.target?.current(monster.目标) === false
          )
            break;
          monster.通向目标路径 = monster.计算目标路径(monster.目标.x, monster.目标.y);
          if (
            ports.isCurrent?.(monster) === false ||
            !monster.目标 ||
            ports.target?.current(monster.目标) === false
          )
            break;
          if (
            monster.通向目标路径 &&
            !(monster.通向目标路径.length > 1 && hidden() && status?.类型 !== '魅惑')
          ) {
            invokePulseMonsterAttack(actor, ports, monster);
          }
          if (monster.当前生命值 <= 0) break;
        }
        if (monster?.本回合行动次数 > 1) monster.本回合行动次数 = 1;
        if (ports.isCurrent?.(monster) !== false && monster instanceof ports.types.大魔法师)
          monster.更新技能冷却();
      }
    } finally {
      if (ports.isCurrent?.(monster) !== false) monster.基础移动距离 = originalMovementDistance;
    }
  }
}
