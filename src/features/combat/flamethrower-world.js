import {
  callWeaponPort,
  invokeWeaponEffect,
  invokeWeaponMethod,
  selectWeaponMethod,
  constructWeaponEffect,
  assignWeaponField,
} from './weapon-calls.js';

const cellAt = (scope, x, y) => callWeaponPort(scope, scope.ports, 'getDungeon')[y][x];

function hasItemType(scope, cell, name) {
  const item = scope.observe(cell?.关联物品);
  const Type = callWeaponPort(scope, scope.ports, 'getEntityType', [name], item);
  const matches = item instanceof Type;
  scope.check(item);
  return matches;
}

function callEntityMethod(scope, item, name, args = []) {
  scope.observe(item);
  const method = callWeaponPort(scope, scope.ports, 'getEntityMethod', [item, name], item);
  return invokeWeaponMethod(scope, item, method, args, item);
}

function createFire(scope, target) {
  const Fire = callWeaponPort(scope, scope.ports, 'getEntityType', ['火焰物品'], target);
  const fire = constructWeaponEffect(scope, Fire, [{ 强化: scope.item.强化 }], target);
  scope.observe(fire);
  return fire;
}

function placeItem(scope, item, x, y) {
  scope.observe(item);
  return invokeWeaponEffect(
    scope,
    callWeaponPort(scope, scope.ports, 'getPlaceItem', [], item),
    [item, x, y],
    item,
  );
}

/** Fence removal precedes line checking, even for a cell which the later ray cannot reach. */
function burnFence(scope, x, y) {
  if (!hasItemType(scope, cellAt(scope, x, y), '木栅栏')) return;
  // The original re-reads the cell for its optional method call; a removed cell skips only that call.
  const cell = cellAt(scope, x, y);
  if (cell != null) callEntityMethod(scope, cell.关联物品, '移除自身');
  placeItem(scope, createFire(scope), x, y);
  invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getLog'), [
    `木栅栏在 (${x}, ${y}) 被喷火枪烧毁了！`,
    '成功',
  ]);
}

/** Vertical then horizontal; the origin intentionally occurs twice and is not deduplicated. */
export function collectFlamethrowerArea(scope, user, range, x, y) {
  const cells = [];
  for (const vertical of [true, false]) {
    for (let offset = -range; offset <= range; offset++) {
      const coordinate = (vertical ? y : x) + offset;
      if (coordinate >= 0 && coordinate < callWeaponPort(scope, scope.ports, 'getSize')) {
        const cellX = vertical ? x : coordinate;
        const cellY = vertical ? coordinate : y;
        burnFence(scope, cellX, cellY);
        const canReach = invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getQuickLine'), [
          user.x,
          user.y,
          cellX,
          cellY,
          Math.abs(offset),
          true,
        ]);
        if (canReach) cells.push({ x: cellX, y: cellY });
      }
      scope.check();
    }
  }
  return cells;
}

function appendWorldTimer(scope, item) {
  const timers = callWeaponPort(scope, scope.ports, 'getWorldTimers', [], item);
  const push = selectWeaponMethod(scope, timers, 'push', item);
  invokeWeaponMethod(scope, timers, push, [item], item);
}

function evaporateWater(scope, cell, x, y) {
  const enhanced = scope.item.强化;
  scope.check();
  if (
    !enhanced ||
    !cell ||
    !(
      cell.环境 === callWeaponPort(scope, scope.ports, 'getEnvironmentType', ['水']) ||
      cell.环境 === callWeaponPort(scope, scope.ports, 'getEnvironmentType', ['血水'])
    )
  )
    return;
  assignWeaponField(scope, cell, '环境', null);
  if (!cell.关联物品) {
    const Smoke = callWeaponPort(scope, scope.ports, 'getEntityType', ['烟雾']);
    const smoke = constructWeaponEffect(scope, Smoke, [{ 倒计时: 10, 爆炸时间: 10 }]);
    scope.check(smoke);
    if (placeItem(scope, smoke, x, y)) {
      appendWorldTimer(scope, smoke);
      invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getLog'), [
        '高温将水蒸发成了浓厚的烟雾！',
        '信息',
      ]);
    }
  }
  scope.check();
}

function igniteGrass(scope, x, y) {
  placeItem(scope, createFire(scope), x, y);
  invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getLog'), [
    `草地在 (${x}, ${y}) 被点燃了！`,
    '警告',
  ]);
}

function replacePlant(scope, cell, x, y) {
  const plant = cell.关联物品;
  scope.observe(plant);
  // Select the assignment destination before filtering: ID getters may replace the live world.
  const writeTimers = callWeaponPort(scope, scope.ports, 'getWorldTimersWriter', [], plant);
  const timers = callWeaponPort(scope, scope.ports, 'getWorldTimers', [], plant);
  const filter = selectWeaponMethod(scope, timers, 'filter', plant);
  const remaining = invokeWeaponMethod(
    scope,
    timers,
    filter,
    [
      (timer) => {
        const keep = timer.唯一标识 !== plant.唯一标识;
        scope.check(plant);
        return keep;
      },
    ],
    plant,
  );
  invokeWeaponEffect(scope, writeTimers, [remaining], plant);
  const fire = createFire(scope, plant);
  assignWeaponField(scope, cell, '关联物品', fire, plant);
  assignWeaponField(scope, fire, 'x', x, plant);
  assignWeaponField(scope, fire, 'y', y, plant);
  appendWorldTimer(scope, fire);
  invokeWeaponEffect(
    scope,
    callWeaponPort(scope, scope.ports, 'getLog', [], plant),
    [`${plant.名称} 在 (${x}, ${y}) 被点燃了！`, '警告'],
    plant,
  );
}

function hitMonster(scope, cell, attack, shot) {
  if (!cell || !scope.observe(cell.关联怪物)) return;
  const living = scope.observe(cell.关联怪物);
  const alive = living.当前生命值 > 0;
  scope.check(living);
  if (!alive || shot.targets.has(scope.observe(cell.关联怪物))) return;
  const target = scope.observe(cell.关联怪物);
  const before = target.当前生命值;
  scope.check(target);
  const receiveDamage = callWeaponPort(scope, scope.ports, 'getTargetDamage', [target], target);
  invokeWeaponMethod(scope, target, receiveDamage, [attack, '玩家'], target);
  const actual = before - target.当前生命值;
  scope.check(target);
  if (actual > 0) {
    shot.damage += actual;
    shot.targets.add(target);
  }
}

function affectEnvironment(scope, cell, x, y, attack, shot) {
  if (
    cell?.环境 === callWeaponPort(scope, scope.ports, 'getEnvironmentType', ['草地']) &&
    invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getRandom')) > 0.8
  ) {
    igniteGrass(scope, x, y);
  } else if (hasItemType(scope, cell, '荆棘丛') || hasItemType(scope, cell, '灌木丛')) {
    replacePlant(scope, cell, x, y);
  } else if (
    cell &&
    hasItemType(scope, cell, '祭坛类') &&
    cell.关联物品.自定义数据.get('激活条件') === '火焰净化' &&
    !cell.关联物品.自定义数据.get('已激活')
  ) {
    callEntityMethod(scope, cell.关联物品, '激活', [scope.actor]);
  } else {
    hitMonster(scope, cell, attack, shot);
  }
}

/** Environment branches retain their original priority over monster damage. */
export function applyFlamethrowerArea(scope, cells, attack, shot) {
  cells.forEach(({ x, y }) => {
    scope.check();
    shot.affected.push({ x, y });
    const cell = cellAt(scope, x, y);
    if (hasItemType(scope, cell, '炸弹')) callEntityMethod(scope, cell.关联物品, '触发爆炸');
    if (hasItemType(scope, cell, '烟雾') || hasItemType(scope, cell, '烟雾弹')) {
      const ignite = callWeaponPort(scope, scope.ports, 'getIgniteSmoke');
      const smoke = scope.observe(cell.关联物品);
      invokeWeaponEffect(scope, ignite, [smoke], smoke);
      return;
    }
    evaporateWater(scope, cell, x, y);
    affectEnvironment(scope, cell, x, y, attack, shot);
    scope.check();
  });
  scope.check();
}
