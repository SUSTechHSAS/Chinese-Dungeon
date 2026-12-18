export function getWallCharacter(cell, dungeon, ports) {
  const upNeighbor = cell.y > 0 && dungeon[cell.y - 1][cell.x].背景类型 === ports.data.getWallCellType();
  const downNeighbor =
    cell.y < ports.world.getDungeonSize() - 1 &&
    dungeon[cell.y + 1][cell.x].背景类型 === ports.data.getWallCellType();
  const leftNeighbor = cell.x > 0 && dungeon[cell.y][cell.x - 1].背景类型 === ports.data.getWallCellType();
  const rightNeighbor =
    cell.x < ports.world.getDungeonSize() - 1 &&
    dungeon[cell.y][cell.x + 1].背景类型 === ports.data.getWallCellType();
  const connections =
    (upNeighbor ? 1 : 0) | (downNeighbor ? 2 : 0) | (leftNeighbor ? 4 : 0) | (rightNeighbor ? 8 : 0);
  if (connections === 0) return '#';
  const map = {
    0: ' ',
    1: '│',
    2: '│',
    3: '│',
    4: '─',
    5: '┘',
    6: '┐',
    7: '┤',
    8: '─',
    9: '└',
    10: '┌',
    11: '├',
    12: '─',
    13: '┴',
    14: '┬',
    15: '┼',
  };
  return map[connections] || '#';
}

/** Project one dungeon cell to terminal glyphs using the selected actor and live world rules. */
export function getTerminalCellCharacter(actor, x, y, ports) {
  if (x < 0 || x >= ports.getDungeonSize(actor) || y < 0 || y >= ports.getDungeonSize(actor)) return ' ';

  const position = ports.getActorPosition(actor);
  if (position.x === x && position.y === y) return '@';

  const cell = ports.getDungeon(actor)[y]?.[x];
  if (!cell) return '   ';

  const monster = cell.关联怪物;
  if (monster) return monster.图标 || 'M';

  const item = cell.关联物品;
  if (item && !item.是否为隐藏物品) return item.图标 || '§';

  switch (cell.背景类型) {
    case ports.getCellType(actor, '墙壁'):
      return ports.getWallCharacter(actor)(cell);
    case ports.getCellType(actor, '门'):
      return ' +';
    case ports.getCellType(actor, '上锁的门'):
      return ' #';
    case ports.getCellType(actor, '走廊'):
      return ' ·';
    case ports.getCellType(actor, '房间'):
      return ' .';
    default:
      return ' ';
  }
}
