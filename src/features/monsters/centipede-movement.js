function invoke(getMethod, receiver, args) {
  return Reflect.apply(getMethod(), receiver, args);
}

export function isCentipedeSelfCollision(nextX, nextY, path, bodyParts) {
  const nextStepIndex = path.length;
  for (let i = 1; i < bodyParts.length; i++) {
    let predictedPos;
    const historyIndex = nextStepIndex - i;

    if (historyIndex >= 0) {
      predictedPos = path[historyIndex];
    } else {
      predictedPos = { x: bodyParts[i - nextStepIndex].x, y: bodyParts[i - nextStepIndex].y };
    }

    if (predictedPos && predictedPos.x === nextX && predictedPos.y === nextY) return true;
  }
  return false;
}

export function findSingleCentipedePath(monster, startNode, endNode, bodyPartsForCollision, ports) {
  const h = (x, y) => Math.abs(x - endNode.x) + Math.abs(y - endNode.y);
  const open = [
    {
      x: startNode.x,
      y: startNode.y,
      g: 0,
      f: h(startNode.x, startNode.y),
      path: [{ x: startNode.x, y: startNode.y }],
    },
  ];
  const closed = new Set([`${startNode.x},${startNode.y}`]);
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ];
  let nearest = open[0];

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const current = open.shift();

    if (h(current.x, current.y) < h(nearest.x, nearest.y)) nearest = current;
    if (current.x === endNode.x && current.y === endNode.y) return current.path;
    if (current.path.length > monster.跟踪距离 * 1.5) continue;

    for (const { dx, dy } of directions) {
      const nextX = current.x + dx;
      const nextY = current.y + dy;
      const key = `${nextX},${nextY}`;

      if (
        nextX < 0 ||
        nextX >= ports.world.dungeonSize ||
        nextY < 0 ||
        nextY >= ports.world.dungeonSize ||
        closed.has(key)
      ) {
        continue;
      }

      const cell = ports.world.dungeon[nextY]?.[nextX];
      if (
        !cell ||
        [ports.data.wall, ports.data.lockedDoor].includes(cell.背景类型) ||
        (cell.关联物品 && cell.关联物品.阻碍怪物) ||
        (cell.关联怪物 && cell.关联怪物.主体 !== monster) ||
        !invoke(() => ports.effects.getAdjacentMoveCheck(), undefined, [current.x, current.y, nextX, nextY])
      ) {
        continue;
      }

      if (
        invoke(() => ports.monster.getSelfCollision(monster), monster, [
          nextX,
          nextY,
          current.path,
          bodyPartsForCollision,
        ])
      ) {
        continue;
      }

      closed.add(key);
      const path = [...current.path, { x: nextX, y: nextY }];
      const g = current.g + 1;
      const f = g + h(nextX, nextY);
      open.push({ x: nextX, y: nextY, g, f, path });
    }
  }

  return nearest.path.length > 1 ? nearest.path : null;
}

export function findCentipedePath(monster, target, ports) {
  const body = [monster, ...monster.身体部位];
  const pathForward = invoke(() => ports.monster.getSinglePath(monster), monster, [monster, target, body]);
  const reversedBody = body.reverse();
  const newHead = reversedBody[0];

  if (pathForward) return { path: pathForward, needsReversal: false };

  const pathReversed = invoke(() => ports.monster.getSinglePath(monster), monster, [
    newHead,
    target,
    reversedBody,
  ]);
  if (pathReversed) return { path: pathReversed, needsReversal: true };

  return { path: null, needsReversal: false };
}

function isBrokenCentipedeLink(part) {
  return !part.跟随 || part.跟随.当前生命值 <= 0;
}

function damageBrokenCentipedePart(part, ports) {
  if (!isBrokenCentipedeLink(part)) return false;
  invoke(() => ports.monster.getTakeDamage(part), part, [9999]);
  return true;
}

export function tryCentipedePartTurn(part, ports) {
  if (isBrokenCentipedeLink(part)) invoke(() => ports.monster.getTakeDamage(part), part, [9999]);
}

export function moveCentipedePart(part, ports) {
  if (damageBrokenCentipedePart(part, ports)) return;

  const oldX = part.x;
  const oldY = part.y;
  const targetX = part.跟随.前置X;
  const targetY = part.跟随.前置Y;
  if (part.x === targetX && part.y === targetY) return;

  invoke(() => ports.monster.getRestoreBackground(part), part, []);
  part.x = targetX;
  part.y = targetY;
  invoke(() => ports.monster.getSavePositionType(part), part, [part.x, part.y]);
  ports.world.dungeon[part.y][part.x].类型 = ports.data.monsterCell;
  ports.world.dungeon[part.y][part.x].关联怪物 = part;
  ports.world.monsterAnimationState.set(part, {
    旧逻辑X: oldX,
    旧逻辑Y: oldY,
    目标逻辑X: part.x,
    目标逻辑Y: part.y,
    视觉X: oldX,
    视觉Y: oldY,
    动画开始时间: ports.effects.now(),
    正在动画: true,
  });
  part.前置X = oldX;
  part.前置Y = oldY;
}

export function reverseCentipede(monster, ports) {
  if (monster.身体部位.length === 0) return;

  const allParts = [monster, ...monster.身体部位];
  const mid = Math.floor(allParts.length / 2);

  for (let i = 0; i < mid; i++) {
    const partA = allParts[i];
    const partB = allParts[allParts.length - 1 - i];
    const posA = { x: partA.x, y: partA.y };
    const posB = { x: partB.x, y: partB.y };
    const prevPosA = { x: partA.前置X, y: partA.前置Y };
    const prevPosB = { x: partB.前置X, y: partB.前置Y };

    invoke(() => ports.monster.getRestoreBackground(partA), partA, []);
    invoke(() => ports.monster.getRestoreBackground(partB), partB, []);
    partA.x = posB.x;
    partA.y = posB.y;
    partB.x = posA.x;
    partB.y = posA.y;
    partA.前置X = prevPosB.x;
    partA.前置Y = prevPosB.y;
    partB.前置X = prevPosA.x;
    partB.前置Y = prevPosA.y;

    invoke(() => ports.monster.getSavePositionType(partA), partA, [partA.x, partA.y]);
    ports.world.dungeon[partA.y][partA.x].关联怪物 = partA;
    ports.world.dungeon[partA.y][partA.x].类型 = ports.data.monsterCell;
    invoke(() => ports.monster.getSavePositionType(partB), partB, [partB.x, partB.y]);
    ports.world.dungeon[partB.y][partB.x].关联怪物 = partB;
    ports.world.dungeon[partB.y][partB.x].类型 = ports.data.monsterCell;
  }
}

export function moveCentipede(actor, monster, ports) {
  if (ports.effects.random() > monster.移动率) return;
  if (monster.当前生命值 <= 0) return;
  if (monster.受伤冻结回合剩余 > 0) {
    monster.受伤冻结回合剩余--;
    return;
  }

  const target = monster.目标 ?? actor.position;
  const stepsToTake = monster.当前生命值 / monster.生命值 < 0.4 ? 2 : 1;
  for (let step = 0; step < stepsToTake; step++) {
    const { path, needsReversal } = invoke(() => ports.monster.getFindPath(monster), monster, [target]);

    if (needsReversal) invoke(() => ports.monster.getReverse(monster), monster, []);

    const finalPath = needsReversal
      ? invoke(() => ports.monster.getFindPath(monster), monster, [target]).path
      : path;

    if (!finalPath || finalPath.length <= 1) break;

    stepCentipede(monster, finalPath[1], ports);
  }
}

export function fleeCentipede(monster, ports) {
  const escape = monster.目标路径?.at(-1);
  if (!escape) return;
  const path = findSingleCentipedePath(monster, monster, escape, [monster, ...monster.身体部位], ports);
  if (path?.[1]) stepCentipede(monster, path[1], ports);
}

function stepCentipede(monster, nextStepNode, ports) {
  const oldHeadX = monster.x;
  const oldHeadY = monster.y;
  const dx = nextStepNode.x - oldHeadX;
  const dy = nextStepNode.y - oldHeadY;
  if (dx > 0) monster.朝向 = 'E';
  else if (dx < 0) monster.朝向 = 'W';
  else if (dy > 0) monster.朝向 = 'S';
  else if (dy < 0) monster.朝向 = 'N';

  invoke(() => ports.monster.getRestoreBackground(monster), monster, []);
  monster.x = nextStepNode.x;
  monster.y = nextStepNode.y;
  invoke(() => ports.monster.getSavePositionType(monster), monster, [monster.x, monster.y]);
  ports.world.dungeon[monster.y][monster.x].类型 = ports.data.monsterCell;
  ports.world.dungeon[monster.y][monster.x].关联怪物 = monster;
  monster.前置X = oldHeadX;
  monster.前置Y = oldHeadY;

  ports.world.monsterAnimationState.set(monster, {
    旧逻辑X: oldHeadX,
    旧逻辑Y: oldHeadY,
    目标逻辑X: monster.x,
    目标逻辑Y: monster.y,
    视觉X: oldHeadX,
    视觉Y: oldHeadY,
    动画开始时间: ports.effects.now(),
    正在动画: true,
  });
  monster.身体部位.forEach((part) => invoke(() => ports.monster.getExecuteMove(part), part, []));
}
