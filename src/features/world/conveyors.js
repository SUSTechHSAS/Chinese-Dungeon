const VECTORS = Object.freeze({
  N: { dx: 0, dy: -1 },
  S: { dx: 0, dy: 1 },
  E: { dx: 1, dy: 0 },
  W: { dx: -1, dy: 0 },
});

/** Resolve editor remembered values with the original per-field fallback operators. */
export function getConveyorDefaults(configuration = {}, lastPlaced) {
  const remembered = lastPlaced?.自定义数据;
  return {
    方向: configuration.数据?.方向 || remembered?.get('方向') || 'E',
    开关控制: configuration.数据?.开关控制 || remembered?.get('开关控制') || false,
    开关激发: configuration.数据?.开关激发 || remembered?.get('开关激发') || false,
    力度: configuration.数据?.力度 ?? remembered?.get('力度') ?? 1,
  };
}

/** The conveyor landing scan is shared by monsters, items and the local actor. */
export function findConveyorFarthestReachable(ports, startX, startY, dx, dy, force) {
  let finalX = startX;
  let finalY = startY;
  for (let index = 1; index <= force; index++) {
    const nextX = startX + dx * index;
    const nextY = startY + dy * index;
    if (nextX < 0 || nextX >= ports.world.size || nextY < 0 || nextY >= ports.world.size) break;

    const previousX = startX + dx * (index - 1);
    const previousY = startY + dy * (index - 1);
    if (!ports.movement.canMove.call(void 0, previousX, previousY, nextX, nextY)) break;
    const targetCell = ports.world.dungeon[nextY]?.[nextX];
    if (!targetCell || targetCell.关联怪物 || (targetCell.关联物品 && targetCell.关联物品.阻碍怪物)) break;
    finalX = nextX;
    finalY = nextY;
  }
  return { x: finalX, y: finalY };
}

function planEntity(ports, plan, belt, vector, force, entity, kind) {
  if (!entity) return;
  // 718 historically resolved 717 from the shared function scope at call time.
  // Keep that late lookup injectable so a runtime replacement of 717 remains
  // observable instead of silently bypassing the registered rule.
  if (kind !== '怪物' || !entity.固定位置) {
    const target = ports.conveyors.findReachable.call(void 0, belt.x, belt.y, vector.dx, vector.dy, force);
    if (target.x !== belt.x || target.y !== belt.y)
      plan.set(entity, { 新X: target.x, 新Y: target.y, 旧X: belt.x, 旧Y: belt.y, 类型: kind });
  }
  if (belt.自定义数据?.get('开关激发'))
    ports.world.redBlueSwitch = ports.world.redBlueSwitch === '红' ? '蓝' : '红';
}

function commitMonster(ports, monster, move) {
  if (!ports.movement.canMove.call(void 0, move.旧X, move.旧Y, move.新X, move.新Y)) {
    ports.placement.pushCreature.call(void 0, monster.x, monster.y);
    return;
  }
  monster.恢复背景类型();
  ports.world.monsterAnimations.set(monster, {
    旧逻辑X: move.旧X,
    旧逻辑Y: move.旧Y,
    目标逻辑X: move.新X,
    目标逻辑Y: move.新Y,
    视觉X: move.旧X,
    视觉Y: move.旧Y,
    动画开始时间: ports.now(),
    正在动画: true,
  });
  monster.x = move.新X;
  monster.y = move.新Y;
  monster.保存新位置类型(move.新X, move.新Y);
  const targetCell = ports.world.dungeon[move.新Y][move.新X];
  targetCell.类型 = ports.cellTypes.monster;
  targetCell.关联怪物 = monster;
}

function commitItem(ports, item, move) {
  const sourceCell = ports.world.dungeon[move.旧Y][move.旧X];
  sourceCell.关联物品 = sourceCell.关联物品 === item ? null : sourceCell.关联物品;
  if (sourceCell.关联物品 === null) sourceCell.类型 = null;
  item.x = move.新X;
  item.y = move.新Y;
  const targetCell = ports.world.dungeon[move.新Y][move.新X];
  if (targetCell.关联物品 instanceof ports.types.trashCan) {
    ports.world.timers = ports.world.timers.filter(
      (timer) => timer.唯一标识.toString() !== item.唯一标识.toString(),
    );
  }
  targetCell.类型 = ports.cellTypes.item;
  targetCell.关联物品 = item;
}

function commitPlayer(ports, actor, move, local = true) {
  actor.position.x = move.新X;
  actor.position.y = move.新Y;
  actor.playerAnimation = {
    正在动画: true,
    旧逻辑X: move.旧X,
    旧逻辑Y: move.旧Y,
    目标逻辑X: actor.position.x,
    目标逻辑Y: actor.position.y,
    视觉X: move.旧X,
    视觉Y: move.旧Y,
    动画开始时间: ports.now(),
  };
  ports.landing(actor, move.旧X, move.旧Y, move.新X, move.新Y);
  if (local) ports.camera.update.call(void 0);
}

/** Preserve the original scan, plan, switch-toggle and commit phases for one actor. */
export function processConveyorEffects(actor, ports) {
  // The original visits every cell and moves each conveyor item it finds, in row-major order. With
  // the runtime's conveyor registry the same set is found without the scan: none constructed means
  // none on the floor, and when every registered conveyor is the item of its own cell those are
  // exactly the conveyors present. Any other registered conveyor (removed, unplaced, on a cached
  // floor, or sitting in a cell its coordinates do not name) falls back to the full scan.
  const size = ports.world.size;
  const dungeon = ports.world.dungeon;
  const Conveyor = ports.types.conveyor;
  const registry = ports.world.conveyors;
  if (registry && registry.size === 0) return;
  let conveyors = registry ? [] : null;
  if (registry) {
    for (const belt of registry) {
      const { x, y } = belt;
      if (!(belt instanceof Conveyor) || dungeon[y]?.[x]?.关联物品 !== belt || x >= size || y >= size) {
        conveyors = null;
        break;
      }
      conveyors.push(belt);
    }
    if (conveyors && conveyors.length > 1) conveyors.sort((a, b) => a.y - b.y || a.x - b.x);
  }
  if (!conveyors) {
    conveyors = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const item = dungeon[y]?.[x]?.关联物品;
        if (item instanceof Conveyor) conveyors.push(item);
      }
    }
  }
  if (conveyors.length === 0) return;

  const movementPlan = new Map();
  // Other players standing on belts ride them too (application/world-actors.js).
  const others = ports.otherPlayers?.(actor) ?? [];
  for (const belt of conveyors) {
    const cell = ports.world.dungeon[belt.y]?.[belt.x];
    const monster = cell?.关联怪物;
    const item = cell?.关联物品 !== belt ? cell?.关联物品 : null;
    const vector = VECTORS[belt.自定义数据.get('方向')];
    const force = belt.自定义数据.get('力度') ?? 1;
    if (vector && force >= 0) {
      planEntity(ports, movementPlan, belt, vector, force, monster, '怪物');
      if (item && item.能否拾起) planEntity(ports, movementPlan, belt, vector, force, item, '物品');
      if (!ports.localIsObserver && actor.position.x === belt.x && actor.position.y === belt.y)
        planEntity(ports, movementPlan, belt, vector, force, actor, '玩家');
      for (const other of others)
        if (other.position.x === belt.x && other.position.y === belt.y)
          planEntity(ports, movementPlan, belt, vector, force, other, '玩家');
    }
  }

  movementPlan.forEach((move, entity) => {
    const targetCell = ports.world.dungeon[move.新Y]?.[move.新X];
    if (
      !targetCell ||
      (targetCell.关联怪物 && move.类型 !== '玩家') ||
      (targetCell.关联物品 && targetCell.关联物品.阻碍怪物)
    )
      return;
    if (move.类型 === '怪物') {
      commitMonster(ports, entity, move);
    } else if (move.类型 === '物品') {
      commitItem(ports, entity, move);
    } else if (ports.playerAt?.(move.新X, move.新Y, entity)) {
      // Two players never share a cell (application/world-actors.js); the belt holds this one.
    } else if (entity === actor) {
      commitPlayer(ports, actor, move);
    } else {
      commitPlayer(ports, entity, move, false);
    }
  });
}
