import {
  assignWeaponField,
  callWeaponPort,
  invokeWeaponEffect,
  invokeWeaponMethod,
  selectWeaponMethod,
} from './weapon-calls.js';

/** A multi-cell monster is one body, even when a part is the cell inside the pull radius. */
export function hasGravityFootprint(monster) {
  return (
    Array.isArray(monster?.部位列表) &&
    monster.部位列表.length > 0 &&
    Array.isArray(monster.部位偏移) &&
    monster.部位列表.length === monster.部位偏移.length
  );
}

export function resolveGravityTarget(scope, monster) {
  scope.observe(monster);
  const body = monster?.主体;
  if (hasGravityFootprint(body) && body.部位列表.includes(monster)) return scope.observe(body);
  return monster;
}

function footprint(scope, monster, x, y) {
  const cells = [{ monster, x, y }];
  if (hasGravityFootprint(monster))
    monster.部位列表.forEach((part, index) => {
      scope.observe(part);
      const { dx, dy } = monster.部位偏移[index];
      cells.push({ monster: part, x: x + dx, y: y + dy });
    });
  return cells;
}

/** Retain ordinary placement rules, but admit overlapping cells of this same moving body. */
export function canPullMonsterTo(scope, monster, x, y, wielder) {
  if (monster.固定位置) return false;
  const { ports } = scope;
  if (!hasGravityFootprint(monster))
    return invokeWeaponEffect(
      scope,
      callWeaponPort(scope, ports, 'getPositionAvailable', [], monster),
      [x, y, true],
      monster,
    );
  const dungeon = callWeaponPort(scope, ports, 'getDungeon', [], monster);
  return footprint(scope, monster, x, y).every((cell) => {
    if (wielder && cell.x === wielder.x && cell.y === wielder.y) return false;
    const occupant = dungeon[cell.y]?.[cell.x]?.关联怪物;
    const ownCell = occupant === monster || monster.部位列表.includes(occupant);
    return invokeWeaponEffect(
      scope,
      callWeaponPort(scope, ports, 'getPositionAvailable', [], monster),
      [cell.x, cell.y, true, ownCell],
      monster,
    );
  });
}

/** Restore and claim the whole footprint without adding a second monster-list entry. */
export function movePulledMonster(scope, monster, x, y) {
  const { ports } = scope;
  const relocate = selectWeaponMethod(scope, ports, 'relocateMonster', monster);
  if (typeof relocate === 'function') {
    const moved = invokeWeaponMethod(
      scope,
      ports,
      relocate,
      [monster, x, y, () => scope.check(monster)],
      monster,
    );
    // Managed refusals never fall through to an unguarded partial native move.
    if (moved !== undefined) return moved === true;
  }
  const cells = footprint(scope, monster, x, y);
  const restoreBackground = callWeaponPort(
    scope,
    ports,
    'getEntityMethod',
    [monster, '恢复背景类型'],
    monster,
  );
  invokeWeaponMethod(scope, monster, restoreBackground, [], monster);
  assignWeaponField(scope, monster, 'x', x, monster);
  assignWeaponField(scope, monster, 'y', y, monster);

  const savePosition = callWeaponPort(scope, ports, 'getEntityMethod', [monster, '保存新位置类型'], monster);
  invokeWeaponMethod(scope, monster, savePosition, [x, y], monster);

  const destinationCell = callWeaponPort(scope, ports, 'getDungeon')[y][x];
  const monsterCellType = callWeaponPort(scope, ports, 'getCellTypes').怪物;
  assignWeaponField(scope, destinationCell, '类型', monsterCellType, monster);
  const liveDestinationCell = callWeaponPort(scope, ports, 'getDungeon')[y][x];
  assignWeaponField(scope, liveDestinationCell, '关联怪物', monster, monster);
  for (const cell of cells.slice(1)) {
    assignWeaponField(scope, cell.monster, 'x', cell.x, monster);
    assignWeaponField(scope, cell.monster, 'y', cell.y, monster);
    const destination = callWeaponPort(scope, ports, 'getDungeon')[cell.y][cell.x];
    assignWeaponField(scope, destination, '类型', monsterCellType, monster);
    assignWeaponField(scope, destination, '关联怪物', cell.monster, monster);
  }
}
