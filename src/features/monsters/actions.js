/**
 * features/monsters/actions
 * One monster's turn: repeat the action count, pick a target, path or wander, then move, chase,
 * attack or draw its bar. Stealth, invisibility and the throne phases keep their original order.
 */
import { getActiveEquipment } from '../player/equipment-query.js';
import { isMazeFloor, monsterRouteBudget } from './navigation.js';

/** Four-neighbour list shared by the wander and guardian fallbacks. */
function movableDirections(ports, m) {
  return [
    { dx: 0, dy: -1 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
  ].filter((dir) =>
    Reflect.apply(ports.effects.getCheckMovement(ports.actor), undefined, [
      m.x,
      m.y,
      m.x + dir.dx,
      m.y + dir.dy,
    ]),
  );
}

/** Stealth replaces the path with one random step towards the player's position. */
function wanderTowardsPlayer(ports, m, focus = ports.actor) {
  const 可移动方向 = movableDirections(ports, m);
  if (可移动方向.length > 0) {
    const 随机方向 =
      可移动方向[
        Math.floor(Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []) * 可移动方向.length)
      ];
    const 随机路径 = [{ x: m.x + 随机方向.dx, y: m.y + 随机方向.dy }];
    m.通向目标路径 = 随机路径;
    m.目标路径 = 随机路径;
    m.目标 = ports.localIsObserver ? focus.position : { x: focus.position.x, y: focus.position.y };
  }
}

/**
 * Throne guardian fallback. The two call sites differ: only the one inside a live path shifts the
 * path arrays, so the flag stays explicit instead of merging them.
 */
function guardianFallback(ports, m, shiftPath) {
  const 可移动方向 = movableDirections(ports, m);
  if (可移动方向.length <= 0) return;
  const 随机方向 =
    可移动方向[
      Math.floor(Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []) * 可移动方向.length)
    ];
  m.目标路径 = [{ x: m.x + 随机方向.dx, y: m.y + 随机方向.dy }];
  m.目标 = { x: m.x + 随机方向.dx, y: m.y + 随机方向.dy };
  m.尝试移动(ports.actor);
  if (shiftPath && m.目标路径 && m.通向目标路径) {
    m.通向目标路径.shift();
    m.目标路径.shift();
  }
}

export function invokeMonsterAttack(ports, monster) {
  const method = monster.尝试攻击;
  const actorBoundTypes = [
    ports.types.怪物,
    ports.types.巡逻怪物,
    ports.types.瞬移怪物,
    ports.types.米诺陶,
    ports.types.王座守护者,
    ports.types.墓碑,
    ports.types.大魔法师,
    ports.types.盗贼怪物,
    ports.types.蜈蚣怪物,
    ports.types.蜈蚣部位,
    // Its attack takes the actor like the classes above; leaving it out made every turn throw.
    ports.types.移动弹幕,
  ];
  const actorBound = actorBoundTypes.some((Type) => Type?.prototype?.尝试攻击 === method);
  const rangedTrapBound =
    ports.types.远射陷阱 &&
    monster instanceof ports.types.远射陷阱 &&
    method === ports.types.远射陷阱.prototype.尝试攻击;
  return Reflect.apply(method, monster, actorBound || rangedTrapBound ? [ports.actor] : []);
}

export function invokeMonsterTargetSelection(ports, monster) {
  const method = monster.选择目标;
  const actorBound = ports.types.米诺陶 && monster instanceof ports.types.米诺陶;
  return Reflect.apply(method, monster, actorBound ? [ports.actor] : []);
}

/** Target selection, the gold-distance bonus and the route decision for one action. */
function chooseMonsterRoute(ports, m, context) {
  if (m.始终追踪玩家) {
    m.追踪玩家(ports.actor);
  }

  if (
    !ports.localIsObserver &&
    context.有金质装备 &&
    Math.abs(m.x - ports.actor.position.x) + Math.abs(m.y - ports.actor.position.y) > 5
  )
    m.基础移动距离 += 1;

  const previousTarget = m.目标;
  const 目标 = invokeMonsterTargetSelection(ports, m);
  m.目标 = 目标;
  if (!目标) {
    m.通向目标路径 = null;
    m.目标路径 = null;
    m.追击玩家中 = false;
    return false;
  }
  const focus = ports.localIsObserver
    ? (ports.actors ?? []).find(
        (body) => body.position === 目标 || body.activePets.includes(目标) || body.summons.includes(目标),
      )
    : ports.actor;
  context.focus = focus ?? null;
  if (ports.localIsObserver) {
    const equipment = focus ? getActiveEquipment(focus) : [];
    context.玩家穿了潜行靴子 = equipment.some((item) => item instanceof ports.types.潜行靴子);
    context.有金质装备 = equipment.some((item) => item?.材质 === ports.data.材质.金质);
  }
  const 距离玩家 = focus ? Math.abs(m.x - focus.position.x) + Math.abs(m.y - focus.position.y) : Infinity;
  if (ports.localIsObserver && context.有金质装备 && 距离玩家 > 5) {
    m.基础移动距离 += 1;
  }

  const x = 目标.x;
  const y = 目标.y;

  let 可以追踪 = true;
  if (
    context.玩家穿了潜行靴子 &&
    ports.world.怪物状态表.get(m)?.类型 !== '魅惑' &&
    目标 === focus?.position
  ) {
    可以追踪 = Reflect.apply(ports.effects.getFastLineCheck(ports.actor), undefined, [
      m.x,
      m.y,
      focus.position.x,
      focus.position.y,
      m.跟踪距离,
    ]);
  }

  const 曼哈顿距离 = Math.abs(m.x - x) + Math.abs(m.y - y);

  // A bend can briefly take a pursuer farther away than its initial detection radius.
  const continuing = 曼哈顿距离 > m.跟踪距离 && m.追击玩家中 && 目标 === previousTarget &&
    目标 === focus?.position && isMazeFloor(ports.world);
  if (可以追踪 && 曼哈顿距离 <= monsterRouteBudget(m.跟踪距离, continuing) && m.移动距离 > 0 && m.移动率 > 0) {
    m.通向目标路径 = m.计算目标路径(x, y);
    if (m.通向目标路径) {
      // A potion target already is the square beside the potion, even for an enhanced boss.
      const standOff = 目标.药水本体X !== undefined ? 0 : Math.floor(m.攻击范围 / 2);
      const 截断点 = Math.max(0, m.通向目标路径.length - standOff);
      m.目标路径 = m.通向目标路径.slice(0, 截断点);
    } else {
      m.目标路径 = null;
    }
  } else {
    m.通向目标路径 = null;
    m.目标路径 = null;
    if (context.玩家穿了潜行靴子) {
      wanderTowardsPlayer(ports, m, focus);
    }
  }
  return true;
}

export function blocksAction(status) {
  return status?.类型 === '眩晕' || status?.类型 === '冻结' || status?.类型 === '恐惧';
}

// A control turn is spent while the status is still attached, including its last turn.
// Only an actual thaw potion may act during freeze. It removes the status itself.
export function runControlledTurn(ports, m, status, statuses) {
  m.追击玩家中 = false;
  if (!ports.types.超速怪物 || !(m instanceof ports.types.超速怪物)) m.本回合行动次数 = 1;
  if (status.类型 === '恐惧') ports.runFrightenedMonster?.(m);
  else if (status.类型 === '冻结' && m.携带药水?.类型 === '永久解冻') m.尝试使用药水(ports.actor);
  if (ports.isCurrent?.(m) === false) return;
  if (statuses.get(m) === status) status.更新状态();
  if (m.当前生命值 > 0 && ports.isCurrent?.(m) !== false) m.绘制血条();
}

export function runMonsterActions(ports, m, context) {
  if (ports.shouldTickMonster?.(m) === false) return;
  const 我的状态 = ports.world.怪物状态表.get(m);
  const onBelt = ports.world.地牢[m.y]?.[m.x]?.关联物品 instanceof ports.types.传送带;
  if (!onBelt && blocksAction(我的状态)) return runControlledTurn(ports, m, 我的状态, ports.world.怪物状态表);
  我的状态?.更新状态();
  if (onBelt || m.当前生命值 <= 0) return;
  const 行动次数 = m.本回合行动次数 || 1;
  const 原始移动距离 = m.基础移动距离;
  for (let i = 0; i < 行动次数; i++) {
    if (i > 0 && blocksAction(ports.world.怪物状态表.get(m))) break;
    if (m instanceof ports.types.同步怪物 || m instanceof ports.types.巡逻怪物) {
      if (m instanceof ports.types.同步怪物 && ports.localIsObserver) {
        m.目标 = invokeMonsterTargetSelection(ports, m);
        if (!m.目标) continue;
      }
      m.尝试移动(ports.actor);
      if (m.当前生命值 <= 0 || blocksAction(ports.world.怪物状态表.get(m))) break;
      m.目标 = m.选择目标();

      if (m.目标) invokeMonsterAttack(ports, m);
      return;
    }

    if (!chooseMonsterRoute(ports, m, context)) continue;
    if (m.通向目标路径) {
      if (
        m.目标路径 &&
        (m.目标路径.length > 0 || m.目标?.药水本体X !== undefined) &&
        !(
          m.通向目标路径.length > 1 &&
          context.focus?.statuses.some((s) => s.类型 === '隐身') &&
          ports.world.怪物状态表.get(m)?.类型 !== '魅惑' &&
          !(m instanceof ports.types.王座守护者 && m.当前阶段 === 3)
        )
      ) {
        if (ports.world.怪物状态表.get(m)?.类型 !== '魅惑') m.追击玩家中 = true;
        // This route was computed for the current target immediately above. A bomber
        // can use it directly instead of rebuilding a full distance field per player.
        if (ports.localIsObserver && m.携带炸弹 === true && m.类型 === '炸弹怪物')
          m.尝试移动(ports.actor, m.目标路径);
        else m.尝试移动(ports.actor);
        if (m.目标路径 && m.通向目标路径) {
          m.通向目标路径.shift();
          m.目标路径.shift();
        }
      } else {
        m.追击玩家中 = false;
        if (m.x == m.目标.x && m.y == m.目标.y) {
          m.追击玩家中 = true;
          if (context.focus) context.focus.trackingMonsterCount++;
        }
        if (m instanceof ports.types.王座守护者 && !m.强制释放随机技能(ports.actor)) {
          guardianFallback(ports, m, true);
        }
      }

      if (m.当前生命值 <= 0 || blocksAction(ports.world.怪物状态表.get(m))) break;
      if (
        m.通向目标路径 &&
        !(
          m.通向目标路径.length > 1 &&
          context.focus?.statuses.some((s) => s.类型 === '隐身') &&
          ports.world.怪物状态表.get(m)?.类型 !== '魅惑'
        )
      ) {
        invokeMonsterAttack(ports, m);
      } else {
        m.绘制血条();
      }
      if (m.当前生命值 <= 0) break;
      if (m instanceof ports.types.大魔法师) {
        m.更新技能冷却();
      }
    } else {
      m.追击玩家中 = false;
      if (m instanceof ports.types.王座守护者 && !m.强制释放随机技能(ports.actor)) {
        guardianFallback(ports, m, false);
      }
    }
  }
  if (!(m instanceof ports.types.超速怪物) && m?.本回合行动次数 > 1) m.本回合行动次数 = 1;
  m.基础移动距离 = 原始移动距离;
}

/** Only active or permanently tracking monsters take a turn. */
export function runMonsterTurns(ports, context) {
  // forEach walks the list as it was when the turn began. A monster transmuted, split or killed
  // earlier in this turn is no longer in the live list; v1535 still let it act, so it walked back
  // onto the grid as an unlisted ghost (bugfix audit removed-monster-turns). The membership set is
  // rebuilt only when the list is replaced.
  let listed = ports.world.所有怪物;
  let members = new Set(listed);
  listed.forEach((m) => {
    const live = ports.world.所有怪物;
    if (live !== listed) {
      listed = live;
      members = new Set(live);
    }
    if (!members.has(m) || m.当前生命值 <= 0 || ports.shouldTickMonster?.(m) === false) return;
    // Owned summons and projectiles have a separate lifetime and movement controller.
    if (ports.runIndependentMonster?.(m)) return;
    if (m.状态 === ports.data.怪物状态.活跃 || m.始终追踪玩家) {
      runMonsterActions(ports, m, context);
    }
  });
}
