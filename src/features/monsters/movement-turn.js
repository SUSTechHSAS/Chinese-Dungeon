import { bombMonsterIconKey } from './bomb.js';
import { monsterRouteBudget } from './navigation.js';

function invoke(getMethod, receiver, args) {
  return Reflect.apply(getMethod(), receiver, args);
}

function advanceConcealment(monster, ports) {
  if (!monster.永久增益.some((buff) => buff.类型 === '周期隐身')) return;
  if (monster.隐身冷却 === undefined) {
    monster.隐身冷却 = 10 + Math.floor(ports.random() * 5);
    monster.隐身持续 = 0;
  }
  if (monster.隐身持续 > 0) {
    monster.隐身持续--;
    if (monster.隐身持续 <= 0) {
      const type = monster.类型;
      const key = type === '炸弹怪物' ? bombMonsterIconKey(monster.携带炸弹) : type;
      monster.图标 = ports.view.iconMap[key] || 'M';
      monster.隐身冷却 = 10 + Math.floor(ports.random() * 5);
    }
  } else if (monster.隐身冷却 > 0) {
    monster.隐身冷却--;
    if (monster.隐身冷却 <= 0) {
      monster.图标 = ' ';
      monster.隐身持续 = 10 + Math.floor(ports.random() * 3);
      ports.effects.getLog().call(void 0, `${monster.类型} 消失在了阴影中！`, '信息');
    }
  }
}

function applyMovementStatusAndTerrain(actor, monster, ports) {
  let movementRate = monster.移动率;
  const status = ports.world.monsterStatuses.get(monster);
  const statusMovement = ports.movement.consumeStatus(actor, monster, status, movementRate);
  if (statusMovement.stop) return { stop: true };
  movementRate = statusMovement.movementRate;
  if (ports.world.dungeon[monster.y]?.[monster.x]?.环境 === ports.data.environments.水) {
    movementRate *= 0.5;
  }
  if (ports.world.dungeon[monster.y]?.[monster.x]?.环境 === ports.data.environments.血水) {
    monster.移动率 = 0;
    movementRate = 0;
    monster.基础移动距离 = 0;
  }
  return { movementRate, fleeing: status?.类型 === '恐惧', stop: false };
}

/** The player a monster is after stands in a corridor (the actor, or another player's body). */
function isPlayerRoomProtected(actor, ports, body = actor) {
  return (
    ports.world.roomMap[body.position.y][body.position.x] === 0 &&
    (ports.game.status === '游戏中' || ports.game.status === '编辑器游玩') &&
    !ports.game.isCustomLevel
  );
}

function moveAlongTarget(actor, monster, movementRate, ports, fleeing, body) {
  if (!fleeing && monster.受伤冻结回合剩余 > 0) {
    monster.受伤冻结回合剩余 -= 1;
    return true;
  }

  const routeBudget = monsterRouteBudget(monster.跟踪距离, ports.world.maze);
  if (
    !fleeing &&
    routeBudget >= monster.目标路径.length &&
    ports.world.monsterStatuses.get(monster)?.类型 !== '魅惑'
  ) {
    body.trackingMonsterCount++;
  }
  // 通向目标路径 is null when the target cannot be reached; the throne guardian's fallback step still
  // comes here. v1535 threw reading its length, which ended the turn of every later monster
  // (bugfix audit unreachable-target-step); an unreachable target is out of tracking range.
  const 通向长度 = monster.通向目标路径?.length ?? Infinity;
  if (
    !fleeing &&
    (monster.目标路径.length === 0 ||
      (ports.random() > movementRate && !ports.view.animationEnabled) ||
      routeBudget < 通向长度 ||
      monster.目标路径.length > 通向长度) &&
    !monster.目标陷阱
  ) {
    monster.追击玩家中 = false;
    return false;
  }

  if (!fleeing && !ports.types.isBombMonster(monster))
    invoke(() => ports.monster.getEvadeBomb(monster), monster, [actor]);
  if (!monster.目标路径?.length || monster.移动距离 <= 0) return true;
  const oldX = monster.x;
  const oldY = monster.y;
  const next = monster.目标路径[Math.min(monster.移动距离 - 1, monster.目标路径.length - 1)];
  let destination = null;
  if (next) {
    const dx = next.x - monster.x;
    const dy = next.y - monster.y;
    destination = invoke(() => ports.monster.getPlanMovement(monster), monster, [dx, dy]);
    if (destination) {
      const moveIndex =
        monster.通向目标路径?.findIndex((point) => point.x === destination.x && point.y === destination.y) ??
        -1;
      if (moveIndex !== -1 && monster.通向目标路径) {
        monster.通向目标路径 = monster.通向目标路径.slice(moveIndex + 1);
      }
      destination = ports.movement.slideOnIce(monster, destination, dx, dy);
    }
  }

  if (destination && !ports.movement.settleStep(monster, oldX, oldY, destination)) return false;
  return true;
}

function finishMovementTurn(monster, ports) {
  if (monster.接受萨满治疗) {
    ports.effects.getPlanCellEffects().call(void 0, [{ x: monster.x, y: monster.y }], '00FF00', 0);
    monster.接受萨满治疗 = false;
  }
  invoke(() => ports.effects.getHealthBar(monster), monster, []);
}

export function runMonsterMovementTurn(actor, monster, ports, forceFearMovement = false) {
  if (!forceFearMovement) {
    advanceConcealment(monster, ports);
    if (invoke(() => ports.monster.getTryPotion(monster), monster, [actor])) return;
    invoke(() => ports.monster.getTryEscape(monster), monster, [actor]);
  }

  const movement = applyMovementStatusAndTerrain(actor, monster, ports);
  if (movement.stop) return;
  if (forceFearMovement && !movement.fleeing) return;
  const movementRate = movement.movementRate;
  if (monster.当前生命值 <= 0) return;
  // Several players: the corridor rule follows the player this monster is after.
  const body = typeof ports.target?.body === 'function' ? ports.target.body(actor, monster) : actor;
  if (!body || (!movement.fleeing && isPlayerRoomProtected(actor, ports, body))) return;
  if (!monster.目标路径) return;

  if (!moveAlongTarget(actor, monster, movementRate, ports, movement.fleeing, body)) return;
  if (monster.当前生命值 <= 0) return;
  if (movement.fleeing) monster.追击玩家中 = false;
  finishMovementTurn(monster, ports);
}
