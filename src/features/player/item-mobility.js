import {
  callItemWorkflowEffect,
  callItemWorkflowSelectedMethod,
  selectItemWorkflowEffect,
  selectItemWorkflowMethod,
  createObservedItemWorkflowScope,
} from '../items/workflow-scope.js';
import { refundConfiguredItemEnergy } from '../items/item-energy.js';
import { settleWeaponUse } from '../combat/weapon-usage.js';
import { canWeaponAttackTarget } from '../combat/weapon-calls.js';

function mobilityStat(scope, name) {
  if (scope.ports.getMobilityStat) return scope.ports.getMobilityStat(name);
  return scope.item[
    { range: '最终攻击范围', attack: '攻击力', cooldown: '最终冷却回合', durability: '耐久消耗' }[name]
  ];
}

function checkedValue(scope, value) {
  scope.check();
  return value;
}

function mobilityContinues(scope) {
  return !scope.ports.canContinueMobility || scope.ports.canContinueMobility();
}

function findChargeDirection(scope, user) {
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];
  let best = null;
  let maximum = -1;
  directions.forEach((direction) => {
    let count = 0;
    for (let i = 1; i <= mobilityStat(scope, 'range'); i++) {
      const x = user.x + direction.dx * i;
      const y = user.y + direction.dy * i;
      if (
        !callItemWorkflowEffect(
          scope,
          selectItemWorkflowEffect(scope, 'getCanMoveStraight'),
          [user.x, user.y, x, y, true],
          [user],
        )
      )
        break;
      const target = scope.ports.world.dungeon[y]?.[x]?.关联怪物;
      if (target && canWeaponAttackTarget(scope, target)) count++;
    }
    if (count > maximum) {
      maximum = count;
      best = direction;
    }
  });
  scope.check(user);
  return maximum > 0 ? best : null;
}

/** Charge counts associations, not active targets; death may replace/remove that association. */
function chargeThroughCells(scope, user, direction) {
  const path = [];
  let x = user.x;
  let y = user.y;
  let damage = 0;
  for (let i = 1; i <= mobilityStat(scope, 'range') && mobilityContinues(scope); i++) {
    const nextX = user.x + direction.dx * i;
    const nextY = user.y + direction.dy * i;
    if (
      !callItemWorkflowEffect(
        scope,
        selectItemWorkflowEffect(scope, 'getCanMoveStraight'),
        [x, y, nextX, nextY],
        [user],
      )
    )
      break;
    path.push({ x: nextX, y: nextY });
    x = nextX;
    y = nextY;
    const cell = scope.ports.world.dungeon[nextY]?.[nextX];
    if (
      scope.observe(cell?.关联怪物) &&
      (!scope.ports.canAttackTarget || canWeaponAttackTarget(scope, cell.关联怪物))
    ) {
      const health = scope.observe(cell.关联怪物).当前生命值;
      const target = scope.observe(cell.关联怪物);
      const hit = selectItemWorkflowMethod(scope, target, '受伤');
      callItemWorkflowSelectedMethod(scope, target, hit, [mobilityStat(scope, 'attack'), '玩家']);
      let effective = health - scope.observe(cell.关联怪物)?.当前生命值;
      if (!scope.observe(cell.关联怪物)?.当前生命值) effective = health;
      if (effective > 0) damage += effective;
    }
  }
  scope.check(user);
  return { path, x, y, damage };
}

/** This moves the caller (which may be a pet), but payment and equipment remain with the owner. */
export function useChargeItem(scope, user) {
  'use strict';
  scope = createObservedItemWorkflowScope(scope, [user]);
  const { item, actor } = scope;
  scope.check(user);
  if (scope.ports.canStartMobility && !scope.ports.canStartMobility(user)) return false;
  if (item.堆叠数量 <= 0 || item.自定义数据.get('冷却剩余') > 0) return false;
  if (
    !callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getSpendEnergy'), [
      item.自定义数据.get('能量消耗'),
    ])
  ) {
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), ['能量不足！', '错误']);
    return false;
  }
  const direction = findChargeDirection(scope, user);
  if (!direction) {
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), [
      '没有可冲锋的目标方向！',
      '信息',
    ]);
    refundConfiguredItemEnergy(actor, item, scope.ports.settings, () => scope.check());
    return false;
  }
  const travel = chargeThroughCells(scope, user, direction);
  if (travel.path.length > 0 && mobilityContinues(scope)) {
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getCellEffect'), [travel.path, 'FFA500']);
    if (mobilityContinues(scope)) {
      const oldX = user.x;
      const oldY = user.y;
      scope.check(user);
      user.x = travel.x;
      scope.check();
      user.y = travel.y;
      scope.check();
      if (!(user instanceof scope.ports.types.pet))
        callItemWorkflowEffect(
          scope,
          selectItemWorkflowEffect(scope, 'getLanding'),
          [oldX, oldY, user.x, user.y],
          [user],
        );
      callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getUpdateViewport'));
      callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), [
        `发动冲锋！对路径上的敌人造成了 ${travel.damage.toFixed(1)} 点伤害！`,
        '成功',
      ]);
    }
  }
  settleWeaponUse(item, () => selectItemWorkflowEffect(scope, 'getDestroyItem'), undefined, actor, {
    check: () => scope.check(),
    ...(scope.ports.getMobilityStat
      ? {
          getCooldown: () => mobilityStat(scope, 'cooldown'),
          getDurabilityCost: () => mobilityStat(scope, 'durability'),
        }
      : {}),
  });
  callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getRefreshEquipment'));
  return true;
}

function findGrappleAnchor(scope, direction) {
  const { actor, item } = scope;
  let dx = 0,
    dy = 0;
  if (direction === '上') dy = -1;
  else if (direction === '下') dy = 1;
  else if (direction === '左') dx = -1;
  else if (direction === '右') dx = 1;
  for (let i = 1; i <= mobilityStat(scope, 'range'); i++) {
    const x = actor.position.x + dx * i;
    const y = actor.position.y + dy * i;
    if (x < 0 || x >= scope.ports.world.size || y < 0 || y >= scope.ports.world.size) break;
    const cell = scope.ports.world.dungeon[y]?.[x];
    if (!cell) break;
    const previous =
      scope.ports.world.dungeon[actor.position.y + dy * (i - 1)]?.[actor.position.x + dx * (i - 1)];
    if (
      previous &&
      !callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getCanMove'), [
        actor.position.x,
        actor.position.y,
        x,
        y,
        true,
      ])
    )
      return { x: actor.position.x + dx * (i - 1), y: actor.position.y + dy * (i - 1) };
    const room = scope.ports.world.roomMap[y]?.[x];
    const visited = room === -1 || actor.visitedRooms.has(room);
    if (
      [scope.ports.world.cellTypes.墙壁, scope.ports.world.cellTypes.上锁的门].includes(cell.背景类型) ||
      (previous.背景类型 === scope.ports.world.cellTypes.门 && !visited)
    )
      return { x: actor.position.x + dx * (i - 1), y: actor.position.y + dy * (i - 1) };
  }
  return null;
}

/** Hook is a tool, not a target attack; its cooldown precedes fixed-cost durability/destruction. */
export function useGrappleItem(scope) {
  const { actor, item } = scope;
  scope.check();
  if (scope.ports.canStartMobility && !scope.ports.canStartMobility()) return false;
  if (actor.isGrappling) {
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), ['正在使用钩索！', '警告']);
    return false;
  }
  if (item.自定义数据.get('冷却剩余') > 0) {
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), ['钩索还未准备好！', '错误']);
    return false;
  }
  // Waiting/resting is not a facing direction. Old saves can recover it from their history;
  // the explicit field survives bounded-history trimming and later server restarts.
  const directions = ['上', '下', '左', '右'];
  const direction = directions.includes(actor.lastMoveDirection)
    ? actor.lastMoveDirection
    : actor.movementHistory.findLast((value) => directions.includes(value));
  if (!direction) {
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), ['没有移动方向！', '错误']);
    return false;
  }
  const anchor = findGrappleAnchor(scope, direction);
  if (anchor) {
    const path = callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getFindPath'), [
      actor.position.x,
      actor.position.y,
      anchor.x,
      anchor.y,
      mobilityStat(scope, 'range'),
      true,
    ]);
    if (path.length > 1) {
      item.自定义数据.set('冷却剩余', checkedValue(scope, mobilityStat(scope, 'cooldown')));
      scope.check();
      item.自定义数据.set('耐久', checkedValue(scope, item.自定义数据.get('耐久') - 1));
      scope.check();
      if (item.自定义数据.get('耐久') <= 0)
        callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getDestroyItem'), [
          item.唯一标识,
          true,
        ]);
      callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getRefreshEquipment'));
      // Keep the public override and its method-before-argument selection order.
      const move = selectItemWorkflowMethod(scope, item, '开始高速移动');
      callItemWorkflowSelectedMethod(scope, item, move, [path.slice(1)]);
      return true;
    }
  }
  callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getNotify'), [
    '钩索没有勾住任何东西！',
    '错误',
  ]);
  return false;
}

function stopGrapple(scope) {
  'use strict';
  if (scope.ports.finishGrapple) return scope.ports.finishGrapple();
  scope.actor.isGrappling = false;
  callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getClearTimeout'), [
    scope.actor.grappleTimer,
  ]);
}

/** Five-node endpoints have one landing each; the final empty tick still owns the 80ms timer. */
export function startItemGrapple(scope, path) {
  'use strict';
  const operation = scope.ports.createGrappleOperation?.(path);
  if (operation) {
    scope = operation.scope;
    path = operation.path;
  }
  const { actor } = scope;
  const advance = () => {
    scope.check();
    const finished = !actor.isGrappling || path.length === 0;
    scope.check();
    if (finished) return stopGrapple(scope);
    const steps = Math.min(5, path.length);
    const target = path[steps - 1];
    if (
      scope.ports.canTraverseGrapple
        ? scope.ports.canTraverseGrapple(actor.position, path, steps)
        : callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getCanMove'), [
            actor.position.x,
            actor.position.y,
            target.x,
            target.y,
          ])
    ) {
      const oldX = actor.position.x;
      const oldY = actor.position.y;
      actor.position.x = checkedValue(scope, target.x);
      scope.check();
      actor.position.y = checkedValue(scope, target.y);
      scope.check();
      path.splice(0, steps);
      const interrupted = callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getLanding'), [
        oldX,
        oldY,
        actor.position.x,
        actor.position.y,
      ]);
      callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getUpdateViewport'));
      callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getRender'));
      if (interrupted) return stopGrapple(scope);
    } else return stopGrapple(scope);
    const setTimer = selectItemWorkflowEffect(scope, 'getSetGrappleTimer');
    const timer = callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getSetTimeout'), [tick, 80]);
    callItemWorkflowEffect(scope, setTimer, [timer]);
  };
  const tick = () => {
    if (operation && !operation.active()) return operation.finish();
    try {
      return advance();
    } catch (error) {
      operation?.finish();
      if (!operation?.isCancellation(error)) throw error;
    }
  };
  try {
    scope.check();
    actor.isGrappling = true;
    callItemWorkflowEffect(scope, selectItemWorkflowEffect(scope, 'getCellEffect'), [path, '778899', 5]);
    tick();
  } catch (error) {
    operation?.finish();
    if (!operation?.isCancellation(error)) throw error;
  }
}
