/** Restore the terrain cell represented by a monster's saved footprint. */
export function restoreMonsterBackground(monster, ports) {
  // Only the occupant restores its cell. v1535 cleared it unconditionally, so a centipede segment
  // leaving a cell its own head (or any monster) had already entered erased that monster from the
  // grid; the cell then looked empty and other monsters walked onto it (bugfix audit
  // monster-cell-ownership).
  const occupant = ports.world.getCell(monster.y, monster.x).关联怪物;
  if (occupant && occupant !== monster) return;
  ports.world.getCell(monster.y, monster.x).类型 = monster.当前格;
  if (
    monster.当前格 === ports.data.getItemCellType() &&
    ports.world.getCell(monster.y, monster.x).关联物品 === null
  ) {
    ports.world.getCell(monster.y, monster.x).类型 = null;
  }
  if (monster.当前格 === ports.data.getMonsterCellType()) {
    ports.world.getCell(monster.y, monster.x).类型 = null;
  }
  ports.world.getCell(monster.y, monster.x).关联怪物 = null;
}

/** Capture the destination cell type used when this monster later leaves it. */
export function saveMonsterPositionType(monster, x, y, ports) {
  monster.当前格 = ports.world.getCell(y, x).类型;
}
