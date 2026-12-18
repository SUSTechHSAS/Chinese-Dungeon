export function tryMonsterEscape(actor, monster, ports, body = actor) {
  if (!body) return false;
  if (monster.当前生命值 / monster.生命值 > 0.3 || !monster.残血逃跑) {
    monster.目标陷阱 = null;
    return false;
  }
  if (monster.战斗爽 === null) {
    if (ports.random() < 0.5) {
      monster.战斗爽 = false;
      ports.effects.getLog().call(void 0, `${monster.类型} 试图引诱你到陷阱处！`, '警告');
    } else {
      monster.战斗爽 = true;
    }
  } else if (monster.战斗爽) {
    return;
  }

  let bestTrapPath = null;
  if (
    !monster.目标陷阱 ||
    ports.world.dungeon[monster.目标陷阱.y][monster.目标陷阱.x]?.关联物品?.自定义数据?.get('已触发')
  ) {
    const traps = [];
    const radius = 25;
    const centerX = monster.x;
    const centerY = monster.y;
    for (let y = centerY - radius; y <= centerY + radius; y++) {
      for (let x = centerX - radius; x <= centerX + radius; x++) {
        const cell = ports.world.dungeon?.[y]?.[x];
        if (cell?.关联物品 && ports.types.isTrap(cell.关联物品) && !cell.关联物品.自定义数据.get('已触发')) {
          traps.push(cell.关联物品);
        }
      }
    }

    let shortestDistance = Infinity;
    if (traps.length > 0) {
      for (const trap of traps) {
        const path = Reflect.apply(ports.monster.getTargetPath(monster), monster, [trap.x, trap.y]);
        if (path && path.length > 0 && path.length < shortestDistance) {
          shortestDistance = path.length;
          bestTrapPath = path;
        }
      }
    }
  } else {
    bestTrapPath = Reflect.apply(ports.monster.getTargetPath(monster), monster, [
      monster.目标陷阱.x,
      monster.目标陷阱.y,
    ]);
  }

  if (bestTrapPath) {
    monster.目标路径 = bestTrapPath;
    monster.目标陷阱 = monster.目标路径.slice(-1)[0];
    return true;
  }

  const escapePoint = Reflect.apply(ports.monster.getEscapeTarget(monster), monster, [
    body.position.x,
    body.position.y,
    monster.跟踪距离,
    actor,
  ]);
  if (escapePoint) {
    monster.目标路径 = Reflect.apply(ports.monster.getTargetPath(monster), monster, [
      escapePoint.x,
      escapePoint.y,
    ]);
    if (monster.目标路径 && monster.目标路径.length > 0) return true;
  }
  monster.战斗爽 = true;
  return false;
}
