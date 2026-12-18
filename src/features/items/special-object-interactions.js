/** Runtime-free interaction rules for the three special victory/objective entities. */
function assertActor(actor, ports) {
  if (actor == null) throw new TypeError('Special object interaction requires an explicit actor');
  ports.assertActor(actor);
}

export function interactWithMagicCrystal(actor, crystal, ports) {
  assertActor(actor, ports);
  if (crystal.自定义数据.get('已摧毁')) return false;

  const guardedRooms = crystal.自定义数据.get('管辖房间');
  if (guardedRooms && guardedRooms.length > 0) {
    for (const roomName of guardedRooms) {
      const room = ports.world.rooms.find((entry) => entry.名称 === roomName);
      if (room) {
        for (const monster of ports.world.monsters) {
          if (monster.房间ID === room.id && monster.当前生命值 > 0) {
            ports.effects.notify(actor, `水晶受到保护，必须先清除 ${roomName} 内的所有怪物！`, '警告');
            return false;
          }
        }
      }
    }
  }

  crystal.自定义数据.set('已摧毁', true);
  ports.effects.notify(actor, `${crystal.名称}被摧毁了，发出了一声清脆的碎裂声！`, '成功');

  if (
    crystal.x !== null &&
    crystal.y !== null &&
    ports.world.dungeon[crystal.y]?.[crystal.x]?.关联物品 === crystal
  ) {
    ports.world.dungeon[crystal.y][crystal.x].关联物品 = null;
    if (ports.world.dungeon[crystal.y][crystal.x].类型 === ports.data.itemCellType) {
      ports.world.dungeon[crystal.y][crystal.x].类型 = null;
    }
  }
  ports.effects.draw(actor);
  ports.objectives.checkCrystalObjective(actor);
  return true;
}

export function interactWithVictoryFlag(actor, _flag, ports) {
  assertActor(actor, ports);
  if (ports.settings.clearAllMonsters(actor)) {
    const remaining = ports.world.monsters.filter((monster) => {
      if (ports.types.isRangedTrap(actor, monster)) return false;
      if (monster.当前生命值 <= 0) return false;
      return true;
    });

    if (remaining.length === 0) {
      ports.victory.check(actor);
    } else {
      ports.effects.notify(actor, `还有 ${remaining.length} 只怪物没有被清除！`, '警告');
    }
  } else {
    ports.victory.check(actor);
  }
  return true;
}

export function interactWithTrophy(actor, _trophy, ports) {
  assertActor(actor, ports);
  ports.settlement.show(actor);
  return true;
}
