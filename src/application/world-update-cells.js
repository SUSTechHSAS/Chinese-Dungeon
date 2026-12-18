import { restoreWorldCellItem } from '../features/items/network-restoration.js';

export function applyLocalWorldUpdateDirtyCells(runtime, records, itemPorts) {
  records.forEach((update) => {
    const { x, y, 单元格: cellData, 物品: itemData, 怪物: monsterData } = update;
    const cell = runtime.rules.persistence.恢复单元格.call(
      void 0,
      cellData,
      x,
      y,
      new Map(),
      new Map(),
      new Map(),
    );
    runtime.state.world.地牢[y][x] = cell;

    restoreWorldCellItem(itemPorts, cell, itemData);
    if (monsterData) {
      const monster = runtime.rules.persistence.恢复怪物.call(void 0, monsterData, new Map(), new Map());
      cell.关联怪物 = monster;
    }
  });
}
