export function clearRoomContents(room, ports) {
  if (!room) return;

  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const cell = ports.world.dungeon[y]?.[x];
      if (cell) {
        if (cell.关联物品) {
          const timerIndex = ports.world.timers.findIndex(
            (timer) => timer.唯一标识 === cell.关联物品.唯一标识,
          );
          if (timerIndex !== -1) ports.world.timers.splice(timerIndex, 1);
          cell.关联物品 = null;
        }
        if (cell.关联怪物) {
          ports.world.monsters = ports.world.monsters.filter((monster) => monster !== cell.关联怪物);
          cell.关联怪物 = null;
        }
        if (cell.类型 !== null) cell.类型 = null;
        cell.环境 = null;
      }
    }
  }
  Reflect.apply(ports.renderer.draw, ports.renderer.legacyReceiver, []);
}
