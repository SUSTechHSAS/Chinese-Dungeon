function restoreNetworkItemRecord(ports, record) {
  return ports.effects.getRestoreItem().call(void 0, record, new Map());
}

export function restoreWorldCellItem(ports, cell, record) {
  if (record) {
    cell.关联物品 = restoreNetworkItemRecord(ports, record);
  }
}

export function restoreWorldTimerItems(ports, records) {
  const 新计时器 = [];
  records.forEach((record) => {
    const item = restoreNetworkItemRecord(ports, record);
    if (item) {
      新计时器.push(item);
      if (ports.world.地牢[item.y]?.[item.x]) {
        ports.world.地牢[item.y][item.x].关联物品 = item;
      }
    }
  });
  return 新计时器;
}
