/** Clear one world cell while exposing the actor inventory operation explicitly. */
export function resetCell(actor, x, y, refreshWalls = true, ports) {
  const cell = ports.getCell(actor, x, y);
  if (!cell) return;

  if (cell.关联物品) {
    if (cell.关联物品.唯一标识 && ports.hasInventoryItem(actor, cell.关联物品.唯一标识)) {
      ports.getDestroyItem(actor).call(void 0, cell.关联物品.唯一标识, true, actor);
    }
    ports.setTimers(
      actor,
      ports
        .getTimers(actor)
        .filter((timer) => timer.唯一标识.toString() !== cell.关联物品?.唯一标识.toString()),
    );
    ports.setPortals(
      actor,
      ports
        .getPortals(actor)
        .filter((item) => item.唯一标识.toString() !== cell.关联物品?.唯一标识.toString()),
    );
    cell.关联物品 = null;
  }
  if (cell.关联怪物) {
    const currentMonster = cell.关联怪物;
    if (ports.isCentipede(actor, currentMonster)) {
      ports.getBodyParts(actor, currentMonster)?.forEach((part) => ports.removeCentipedePart(actor, part));
      ports.removeEntity(actor, currentMonster);
    } else if (ports.isCentipedePart(actor, currentMonster)) {
      ports
        .getBodyParts(actor, ports.getCentipedeParent(actor, currentMonster))
        ?.forEach((part) => ports.removeCentipedePart(actor, part));
      ports.removeOptionalEntity(actor, ports.getCentipedeParent(actor, currentMonster));
    }
    ports.setMonsters(
      actor,
      ports.getMonsters(actor).filter((monster) => monster !== cell.关联怪物),
    );
    cell.关联怪物 = null;
  }

  if (cell.标识 && ports.getDoorInstances(actor).has(cell.标识)) {
    const door = ports.getDoorInstances(actor).get(cell.标识);
    if (door.房间ID !== null && ports.getRooms(actor)[door.房间ID]) {
      ports.getRooms(actor)[door.房间ID].门 = ports
        .getRooms(actor)
        [door.房间ID].门.filter((doorCell) => !(doorCell.x === x && doorCell.y === y));
    }
    ports.getDoorInstances(actor).delete(cell.标识);
  }

  cell.类型 = null;
  cell.背景类型 = ports.getWallType(actor);
  cell.环境 = null;
  cell.标识 = null;
  cell.钥匙ID = null;
  cell.颜色索引 = ports.getColorCount(actor);
  cell.墙壁 = { 上: false, 右: false, 下: false, 左: false };
  cell.是否强制墙壁 = false;
  cell.阻碍视野 = false;

  if (refreshWalls) ports.getGenerateWalls(actor).call(void 0);
  ports.getRender(actor).call(void 0);
}
