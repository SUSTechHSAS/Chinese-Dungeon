/** One shared-world phase, not one tick per actor. Survival-stone waves are separate. */
export function advanceRoomChallenges(ports) {
  if (ports.world.房间列表.length > 0) {
    ports.world.房间列表.forEach((room) => {
      if (room.类型 === '挑战房间' && room.挑战状态 && room.挑战状态.进行中) {
        room.挑战状态.波次当前回合数--;
        room.挑战状态.波次内怪物 = room.挑战状态.波次内怪物.filter(
          (monster) => monster.当前生命值 > 0 && ports.world.所有怪物.includes(monster),
        );
        if (room.挑战状态.波次内怪物.length === 0) {
          Reflect.apply(ports.effects.getLog(ports.actor), undefined, [
            `房间 ${room.id} 第 ${room.挑战状态.当前波次} 波怪物已清除！`,
            '成功',
          ]);
          Reflect.apply(ports.effects.getNextWave(ports.actor), undefined, [room]);
        } else if (room.挑战状态.当前波次 < room.挑战状态.总波次) {
          if (room.挑战状态.波次当前回合数 <= 0) {
            Reflect.apply(ports.effects.getLog(ports.actor), undefined, [
              `房间 ${room.id} 第 ${room.挑战状态.当前波次} 波时间到！`,
              '警告',
            ]);
            Reflect.apply(ports.effects.getNextWave(ports.actor), undefined, [room]);
          }
        }
      }
    });
  }
}

/** Survival monuments advance only after the world turn's timers and monster actions. */
export function advanceSurvivalChallengeWaves(ports) {
  if (ports.getWorld().房间列表.length > 0) {
    ports.getWorld().房间列表.forEach((room) => {
      if (room?.isSurvivalChallenge) {
        // A host's indexed coordinator verifies its real owner/source lease.
        // It must not acquire authority from whichever active stone a scan finds.
        if (ports.advanceNativeSurvivalRoom?.(room) === true) return;
        const monstersInRoom = ports.getWorld().所有怪物.filter((monster) => monster.房间ID === room.id);
        if (monstersInRoom.length === 0) {
          let monument = null;
          for (const row of ports.getWorld().地牢) {
            for (const cell of row) {
              if (
                ports.isChallengeStone(cell.关联物品) &&
                cell.关联物品.自定义数据.get('已激活') &&
                ports.getWorld().房间地图[cell.y][cell.x] === room.id
              ) {
                monument = cell.关联物品;
                break;
              }
            }
            if (monument) break;
          }
          if (monument) monument.刷新生存挑战下一波(room);
        }
      }
    });
  }
}
