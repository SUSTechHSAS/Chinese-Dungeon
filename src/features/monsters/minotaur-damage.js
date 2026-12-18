function isPositionAvailable(ports, x, y) {
  const check = ports.effects.getPositionAvailable();
  return check.call(undefined, x, y, false);
}

function placeItem(ports, item, x, y) {
  const place = ports.effects.getPlaceItem();
  place.call(undefined, item, x, y);
}

function placeFlag(ports, x, y) {
  const place = ports.effects.getPlaceItem();
  const Flag = ports.types.getFlag();
  place.call(undefined, new Flag(), x, y);
}

function generateMazeExit(ports, x, y) {
  const generate = ports.effects.getGenerateMazeExit();
  generate.call(undefined, x, y);
}

export function damageMinotaur(monster, damage, source, ports) {
  if (source === '火焰' || source === '中毒') return;

  if (monster.当前生命值 > 0) {
    monster.当前生命值 -= damage;
    if (ports.game.chineseMode) monster.触发受击动画();

    if (monster.当前生命值 <= 0) {
      const deathX = monster.x;
      const deathY = monster.y;
      monster.恢复背景类型();
      if (monster.血条元素) monster.血条元素.remove();
      ports.world.removeMonster(monster);

      const adjacentOffsets = [
        [0, 0],
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ];
      const availablePositions = [];

      for (const [dx, dy] of adjacentOffsets) {
        const x = deathX + dx;
        const y = deathY + dy;
        if (isPositionAvailable(ports, x, y)) availablePositions.push({ x, y });
      }

      if (ports.game.mode === '地图编辑器' || ports.game.mode === '编辑器游玩') {
        if (availablePositions.length > 0) {
          const flagPosition = availablePositions.shift();
          placeFlag(ports, flagPosition.x, flagPosition.y);
        } else {
          placeFlag(ports, deathX, deathY);
        }
      } else if (ports.game.mode !== '图鉴') {
        if (availablePositions.length > 0) {
          const hornPosition = availablePositions.shift();
          const horn = new (ports.types.getChargeHorn())({});
          placeItem(ports, horn, hornPosition.x, hornPosition.y);
        }
        if (availablePositions.length > 0) {
          const axePosition = availablePositions.shift();
          const axe = new (ports.types.getBloodthirstyAxe())({ 强化: true });
          placeItem(ports, axe, axePosition.x, axePosition.y);
        }

        if (availablePositions.length > 0) {
          const exitPosition = availablePositions.shift();
          generateMazeExit(ports, exitPosition.x, exitPosition.y);
        } else {
          generateMazeExit(ports, deathX, deathY);
        }
      }

      const notify = ports.effects.getNotify();
      notify.call(undefined, '米诺陶发出一声哀嚎，倒下了...', '成功');
      return;
    }
    monster.绘制血条();
  }
}
