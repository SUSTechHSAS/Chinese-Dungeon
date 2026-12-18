import {
  assignWeaponField,
  callWeaponPort,
  invokeWeaponEffect,
  invokeWeaponMethod,
  selectWeaponMethod,
} from './weapon-calls.js';
import { createObservedItemWorkflowScope } from '../items/workflow-scope.js';

/** Dispatch the complete live weapon override, never a replacement direct hit.
 * Early returns and exceptions intentionally retain the original visited array.
 * The legacy third public argument is not an initial exclusion list.
 */
export function triggerWeaponChain(scope, currentTarget, distance) {
  const checked = createObservedItemWorkflowScope(scope, [currentTarget]);
  const { item: weapon, ports } = scope;
  let first = false;
  const initialize = weapon.访问过 === undefined;
  checked.check();
  if (initialize) {
    assignWeaponField(checked, weapon, '访问过', []);
    first = true;
  }
  const included = weapon.访问过;
  if (
    invokeWeaponMethod(checked, included, selectWeaponMethod(checked, included, 'includes'), [currentTarget])
  )
    return;
  const visited = weapon.访问过;
  invokeWeaponMethod(checked, visited, selectWeaponMethod(checked, visited, 'push'), [currentTarget]);
  const exhausted = distance <= 0;
  checked.check();
  if (exhausted) return;
  const targets = invokeWeaponMethod(checked, weapon, selectWeaponMethod(checked, weapon, '寻找连锁目标'), [
    currentTarget,
    distance,
    weapon.访问过,
  ]);
  for (const entry of targets) {
    checked.check();
    // Keep path -> target -> target.type as distinct live reads. A custom search
    // or use override is checked at its observed boundary, not certified inside.
    invokeWeaponEffect(checked, callWeaponPort(checked, ports, 'getCellEffect'), [entry.路径]);
    const use = selectWeaponMethod(checked, weapon, '使用');
    const target = checked.observe(entry.怪物);
    invokeWeaponMethod(checked, weapon, use, [[target]], target);
    const log = callWeaponPort(checked, ports, 'getLog');
    const loggedTarget = checked.observe(entry.怪物);
    invokeWeaponEffect(checked, log, [`连锁附魔击中了 ${loggedTarget.类型}！`, '成功'], loggedTarget);
  }
  checked.check();
  if (first) assignWeaponField(checked, weapon, '访问过', undefined);
}

/** Four-way reachable-cell search, distinct from player targeting and line of sight. */
export function findWeaponChainTargets(scope, center, distance, attacked) {
  const checked = createObservedItemWorkflowScope(scope, [center]);
  const { ports } = scope;
  const open = [{ x: center.x, y: center.y, 距离: 0, 路径: [] }];
  checked.check();
  const visited = new Set([`${center.x},${center.y} `]);
  checked.check();
  const targets = [];
  for (const monster of attacked) {
    checked.observe(monster);
    visited.add(`${monster.x},${monster.y} `);
    checked.check();
  }
  checked.check();
  const directions = [
    { dx: 1, dy: 0, from: '右', to: '左' },
    { dx: -1, dy: 0, from: '左', to: '右' },
    { dx: 0, dy: 1, from: '下', to: '上' },
    { dx: 0, dy: -1, from: '上', to: '下' },
  ];
  while (open.length > 0) {
    const current = open.shift();
    const exhausted = current.距离 >= distance;
    checked.check();
    if (exhausted) continue;
    for (const { dx, dy, from, to } of directions) {
      const x = current.x + dx;
      const y = current.y + dy;
      checked.check();
      const outside =
        x < 0 ||
        x >= callWeaponPort(checked, ports, 'getSize') ||
        y < 0 ||
        y >= callWeaponPort(checked, ports, 'getSize');
      checked.check();
      if (outside) continue;
      const key = `${x},${y} `;
      checked.check();
      if (visited.has(key)) continue;
      const fromCell = callWeaponPort(checked, ports, 'getDungeon')[current.y][current.x];
      checked.check();
      const toCell = callWeaponPort(checked, ports, 'getDungeon')[y][x];
      checked.check();
      const blocked =
        fromCell.墙壁[from] ||
        toCell.墙壁[to] ||
        toCell.背景类型 === callWeaponPort(checked, ports, 'getCellTypes').墙壁 ||
        toCell.背景类型 === callWeaponPort(checked, ports, 'getCellTypes').上锁的门;
      checked.check();
      if (blocked) continue;
      const path = [...current.路径, { x, y }];
      checked.check();
      let active = false;
      if (toCell.类型 === callWeaponPort(checked, ports, 'getMonsterCellType')) {
        const candidate = checked.observe(toCell.关联怪物);
        active = candidate?.状态 === callWeaponPort(checked, ports, 'getActiveMonsterState', [], candidate);
        checked.check();
      }
      if (active) {
        targets.push({ 怪物: checked.observe(toCell.关联怪物), 路径: path });
        visited.add(key);
      }
      visited.add(key);
      open.push({ x, y, 距离: current.距离 + 1, 路径: path });
    }
  }
  checked.check();
  return targets;
}
