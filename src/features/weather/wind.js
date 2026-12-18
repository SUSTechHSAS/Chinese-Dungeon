/** Resolve one scheduled push, including recursive occupancy and type-specific settlement. */
export function tryMoveWindInstance(instance, movePlan, executed, windX, windY, ports) {
  if (executed.has(instance)) return true;
  if (!movePlan.has(instance)) return true;

  const { 新X, 新Y, 旧X, 旧Y, 类型 } = movePlan.get(instance);
  if (
    新X < 0 ||
    新X >= ports.world.dungeonSize ||
    新Y < 0 ||
    新Y >= ports.world.dungeonSize ||
    !ports.movement.getStraightLineFeasibility().call(void 0, 旧X, 旧Y, 新X, 新Y, true) ||
    [ports.data.cellTypes.墙壁, ports.data.cellTypes.上锁的门].includes(
      ports.world.dungeon[新Y][新X]?.背景类型,
    )
  ) {
    executed.add(instance);
    return false;
  }

  const occupiedCell = ports.world.dungeon[新Y]?.[新X];
  const occupant = occupiedCell?.关联物品 || occupiedCell?.关联怪物;
  if (occupant) {
    const immovableTypes = ['楼梯', '地形', '祭坛', '折跃门'];
    const immovableItem = occupant instanceof ports.types.item && immovableTypes.includes(occupant.类型);
    if (immovableItem) {
      executed.add(instance);
      if (occupant instanceof ports.types.fireItem) {
        if (类型 === '物品' && instance.能否拾起 === false && ['炸弹', '药水弹'].includes(instance.类型))
          return false;
        if (ports.world.dungeon[旧Y]?.[旧X]?.关联物品 === instance) {
          ports.world.dungeon[旧Y][旧X].关联物品 = null;
          if (ports.world.dungeon[旧Y]?.[旧X]?.类型 === ports.data.cellTypes.物品)
            ports.world.dungeon[旧Y][旧X].类型 = null;
          ports.world.dungeon[旧Y][旧X].颜色索引 = ports.data.colors.length;
        }
        ports.notifications.getAddLog().call(void 0, `${instance.名称} 被吹向火焰，烧毁了！`, '信息');
        return true;
      }
      return false;
    }

    if (movePlan.has(occupant) && !executed.has(occupant)) {
      const push = ports.weather.getTryMoveInstance();
      const occupantMoved = push.call(void 0, occupant, movePlan, executed, windX, windY);
      if (!occupantMoved) {
        executed.add(instance);
        return false;
      }
    } else {
      executed.add(instance);
      return false;
    }
  }

  try {
    if (类型 === '物品') {
      const moved = ports.effects?.prepareItemMove?.(instance, 旧X, 旧Y, 新X, 新Y);
      if (moved === false) {
        executed.add(instance);
        return false;
      }
      if (ports.world.dungeon[旧Y]?.[旧X]?.关联物品 === instance) {
        ports.world.dungeon[旧Y][旧X].关联物品 = null;
        if (ports.world.dungeon[旧Y]?.[旧X]?.类型 === ports.data.cellTypes.物品)
          ports.world.dungeon[旧Y][旧X].类型 = null;
        ports.world.dungeon[旧Y][旧X].颜色索引 = ports.data.colors.length;
      }

      instance.x = 新X;
      instance.y = 新Y;

      ports.world.dungeon[新Y][新X].类型 = ports.data.cellTypes.物品;
      ports.world.dungeon[新Y][新X].关联物品 = instance;
      ports.world.dungeon[新Y][新X].颜色索引 = instance.颜色索引;
      moved?.();
      ports.notifications.getAddLog().call(void 0, `${instance.名称} 被大风吹到了 (${新X},${新Y})！`, '信息');
      executed.add(instance);
      return true;
    }

    if (类型 === '怪物') {
      const oldX = instance.x;
      const oldY = instance.y;
      instance.恢复背景类型();
      instance.x = 新X;
      instance.y = 新Y;
      instance.保存新位置类型(新X, 新Y);
      ports.world.dungeon[新Y][新X].类型 = ports.data.cellTypes.怪物;
      ports.world.dungeon[新Y][新X].关联怪物 = instance;
      ports.notifications.getAddLog().call(void 0, `${instance.类型} 被大风吹到了 (${新X},${新Y})！`, '信息');
      instance.处理地形效果();
      ports.world.monsterAnimations.set(instance, {
        旧逻辑X: oldX,
        旧逻辑Y: oldY,
        目标逻辑X: 新X,
        目标逻辑Y: 新Y,
        视觉X: oldX,
        视觉Y: oldY,
        动画开始时间: ports.getNow(),
        正在动画: true,
      });
    }
    executed.add(instance);
    return true;
  } catch (error) {
    ports.platform
      .getConsole()
      .error(`执行移动实例 ${instance?.名称 || '未知'} 到 (${新X}, ${新Y}) 时出错: `, error);
    executed.add(instance);
    return false;
  }
}

function inWindViewport(x, y, viewport) {
  return x >= viewport.startX && x <= viewport.endX && y >= viewport.startY && y <= viewport.endY;
}

/** One row-major union: overlapping players never grant an item a second gust or RNG draw. */
function* windCellCoordinates(viewport, viewports) {
  if (!Array.isArray(viewports)) {
    for (let y = viewport.startY; y <= viewport.endY; y++)
      for (let x = viewport.startX; x <= viewport.endX; x++) yield { x, y };
    return;
  }
  const rows = new Map();
  for (const view of viewports)
    for (let y = view.startY; y <= view.endY; y++) {
      if (!rows.has(y)) rows.set(y, new Set());
      const cells = rows.get(y);
      for (let x = view.startX; x <= view.endX; x++) cells.add(x);
    }
  for (const y of [...rows.keys()].sort((a, b) => a - b))
    for (const x of [...rows.get(y)].sort((a, b) => a - b)) yield { x, y };
}

/** One shared gust; a headless observer contributes neither a body nor a private viewport. */
export function processWindEffect(actor, ports) {
  const viewports = ports.getWindViewports?.();
  if (Array.isArray(viewports) && viewports.length === 0) return;
  const current = ports.captureWindLifetime?.() ?? (() => true);
  if (!current()) return;
  const directions = [
    { dx: 0, dy: -1 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
  ];
  const { dx: windX, dy: windY } = directions[Math.floor(ports.game.random() * 4)];

  // v1535 measured the canvas on screen (getBoundingClientRect / cell size), which forced a layout
  // every turn and made the wind's reach a property of the local window. The canvas is always
  // 相机显示边长 cells plus its border, so that measurement was 相机显示边长 + 1 on every screen;
  // the reach is now that count, the same for every client (bugfix audit wind-viewport).
  const viewportStartX = Math.floor(ports.render.cameraX);
  const viewportStartY = Math.floor(ports.render.cameraY);
  const viewportWidth = ports.render.cameraViewSize + 1;
  const viewportHeight = viewportWidth;
  const viewportEndX = Math.min(ports.world.dungeonSize - 1, viewportStartX + viewportWidth);
  const viewportEndY = Math.min(ports.world.dungeonSize - 1, viewportStartY + viewportHeight);
  const viewport = {
    startX: viewportStartX,
    startY: viewportStartY,
    endX: viewportEndX,
    endY: viewportEndY,
  };
  const inView = (x, y) =>
    Array.isArray(viewports)
      ? viewports.some((view) => inWindViewport(x, y, view))
      : inWindViewport(x, y, viewport);
  const visited = (x, y) => {
    const room = ports.world.roomMap[y][x];
    return Array.isArray(viewports)
      ? viewports.some((view) => inWindViewport(x, y, view) && (view.visitedRooms.has(room) || room === -1))
      : ports.world.visitedRooms.has(room) || room === -1;
  };

  const movePlan = new Map();
  const immovableTypes = ['楼梯', '地形', '祭坛', '折跃门'];

  for (const { x, y } of windCellCoordinates(viewport, viewports)) {
    if (!current()) return;
    const item = ports.world.dungeon[y]?.[x]?.关联物品;
    if (item && !immovableTypes.includes(item.类型) && visited(x, y)) {
      if (ports.game.random() < ports.data.windProbability) {
        const newX = x + windX;
        const newY = y + windY;
        if (
          newX >= 0 &&
          newX < ports.world.dungeonSize &&
          newY >= 0 &&
          newY < ports.world.dungeonSize &&
          ![ports.data.cellTypes.墙壁, ports.data.cellTypes.上锁的门].includes(
            ports.world.dungeon[newY][newX]?.背景类型,
          ) &&
          ports.movement.getStraightLineFeasibility().call(void 0, x, y, newX, newY, true) &&
          visited(x, y) &&
          (!(item instanceof ports.types.gasTrap) || !item.自定义数据.get('已触发'))
        ) {
          movePlan.set(item, { 新X: newX, 新Y: newY, 旧X: x, 旧Y: y, 类型: '物品' });
        }
      }
    }
  }

  ports.world.allMonsters.forEach((monster) => {
    const { x, y } = monster;
    if (monster.状态 === ports.data.monsterStatuses.活跃 && inView(x, y)) {
      if (ports.game.random() < ports.data.windProbability) {
        const newX = x + windX;
        const newY = y + windY;
        if (
          newX >= 0 &&
          newX < ports.world.dungeonSize &&
          newY >= 0 &&
          newY < ports.world.dungeonSize &&
          ![ports.data.cellTypes.墙壁, ports.data.cellTypes.上锁的门].includes(
            ports.world.dungeon[newY][newX]?.背景类型,
          ) &&
          ports.movement.getStraightLineFeasibility().call(void 0, x, y, newX, newY, true)
        ) {
          movePlan.set(monster, { 新X: newX, 新Y: newY, 旧X: x, 旧Y: y, 类型: '怪物' });
        }
      }
    }
  });

  if (
    ports.localIsObserver !== true &&
    actor.position.x >= viewportStartX &&
    actor.position.x <= viewportEndX &&
    actor.position.y >= viewportStartY &&
    actor.position.y <= viewportEndY
  ) {
    if (ports.game.random() < ports.data.windProbability) {
      const newX = actor.position.x + windX;
      const newY = actor.position.y + windY;
      if (
        newX >= 0 &&
        newX < ports.world.dungeonSize &&
        newY >= 0 &&
        newY < ports.world.dungeonSize &&
        ![ports.data.cellTypes.墙壁, ports.data.cellTypes.上锁的门].includes(
          ports.world.dungeon[newY][newX]?.背景类型,
        ) &&
        ports.movement
          .getStraightLineFeasibility()
          .call(void 0, actor.position.x, actor.position.y, newX, newY, true)
      ) {
        movePlan.set(actor.position, {
          新X: newX,
          新Y: newY,
          旧X: actor.position.x,
          旧Y: actor.position.y,
          类型: '玩家',
        });
      }
    }
  }

  // Other players in reach (application/world-actors.js) are blown about as well.
  const others = (ports.otherPlayers?.() ?? []).filter(
    (other) => inView(other.position.x, other.position.y) && ports.game.random() < ports.data.windProbability,
  );

  const executed = new Set();
  const pendingInstances = Array.from(movePlan.keys());
  pendingInstances
    .filter((instance) => instance instanceof ports.types.item)
    .forEach((item) => {
      if (!current()) return;
      ports.weather.getTryMoveInstance().call(void 0, item, movePlan, executed, windX, windY);
    });
  pendingInstances
    .filter((instance) => instance instanceof ports.types.monster)
    .forEach((monster) => {
      if (!current()) return;
      ports.weather.getTryMoveInstance().call(void 0, monster, movePlan, executed, windX, windY);
    });

  let playerTargetX = actor.position.x;
  let playerTargetY = actor.position.y;
  if (
    current() &&
    ports.localIsObserver !== true &&
    movePlan.has(actor.position) &&
    !executed.has(actor.position)
  ) {
    const { 新X, 新Y } = movePlan.get(actor.position);
    const finalCell = ports.world.dungeon[新Y]?.[新X];
    const finalOccupant = finalCell?.关联物品;
    const finalOccupantImmovable =
      finalOccupant && (immovableTypes.includes(finalOccupant.类型) || finalOccupant.能否拾起 === false);

    if (!finalOccupantImmovable) {
      actor.playerAnimation = {
        正在动画: true,
        旧逻辑X: actor.position.x,
        旧逻辑Y: actor.position.y,
        目标逻辑X: 新X,
        目标逻辑Y: 新Y,
        视觉X: actor.position.x,
        视觉Y: actor.position.y,
        动画开始时间: ports.getNow(),
      };
      const oldX = actor.position.x;
      const oldY = actor.position.y;
      actor.position.x = 新X;
      actor.position.y = 新Y;
      playerTargetX = 新X;
      playerTargetY = 新Y;
      ports.effects.getProcessPlayerLanding().call(void 0, oldX, oldY, playerTargetX, playerTargetY, actor);
      executed.add(actor.position);
    } else {
      ports.notifications.getAddLog().call(void 0, '你试图被风吹动，但撞到了障碍物！', '信息');
    }
  }

  for (const other of others) {
    if (!current()) return;
    blowOtherPlayer(other, windX, windY, immovableTypes, ports);
  }

  if (!current()) return;

  ports.effects.getUpdateObjectIndicators().call(void 0);
  ports.world.allMonsters.forEach((monster) => monster.绘制血条());
}

/** One gust on another player: the same reach and blockers as the local player, never onto a player. */
function blowOtherPlayer(other, windX, windY, immovableTypes, ports) {
  if (ports.canBlowPlayer?.(other) === false) return;
  const { x, y } = other.position;
  const newX = x + windX;
  const newY = y + windY;
  if (newX < 0 || newX >= ports.world.dungeonSize || newY < 0 || newY >= ports.world.dungeonSize) return;
  const cell = ports.world.dungeon[newY][newX];
  if ([ports.data.cellTypes.墙壁, ports.data.cellTypes.上锁的门].includes(cell?.背景类型)) return;
  if (!ports.movement.getStraightLineFeasibility().call(void 0, x, y, newX, newY, true)) return;
  const occupant = cell?.关联物品;
  if (occupant && (immovableTypes.includes(occupant.类型) || occupant.能否拾起 === false)) return;
  if (ports.playerAt?.(newX, newY, other)) return;
  other.position.x = newX;
  other.position.y = newY;
  ports.effects.getProcessPlayerLanding().call(void 0, x, y, newX, newY, other);
}
