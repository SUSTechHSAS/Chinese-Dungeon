/**
 * Bucket and liquid rules. World effects are committed by the feature, while
 * inventory/equipment replacement is supplied by the application adapter.
 */

function requireActor(actor, ports) {
  if (!actor) throw new TypeError('Bucket operation requires an explicit actor');
  ports.assertActor(actor);
  return actor;
}

function cellAt(ports, x, y) {
  return ports.world.dungeon[y]?.[x] ?? null;
}

function isFloorCell(cell, ports) {
  return (
    cell && (cell.背景类型 === ports.data.cellType.room || cell.背景类型 === ports.data.cellType.corridor)
  );
}

function reachable(ports, actor, range) {
  return ports.pathfinding.reachable(actor.position.x, actor.position.y, range);
}

function snapshotCells(ports, positions) {
  return positions
    .map(({ x, y }) => {
      const cell = cellAt(ports, x, y);
      return cell
        ? {
            cell,
            environment: cell.环境,
            potionData: cell.药水数据,
            item: cell.关联物品,
            type: cell.类型,
            color: cell.颜色索引,
          }
        : null;
    })
    .filter(Boolean);
}

function restoreCells(snapshot) {
  for (const entry of snapshot) {
    entry.cell.环境 = entry.environment;
    entry.cell.药水数据 = entry.potionData;
    entry.cell.关联物品 = entry.item;
    entry.cell.类型 = entry.type;
    entry.cell.颜色索引 = entry.color;
  }
}

function replaceWithEmptyBucket(item, actor, ports, message, log = false) {
  const replacement = new ports.types.emptyBucket({
    强化: item.强化,
    数据: { 耐久: item.自定义数据.get('耐久'), 原耐久: item.自定义数据.get('原耐久') },
  });
  if (!ports.inventory.replace(actor, item, replacement)) {
    ports.notifications.display('背包已满，无法变回空桶！', '错误');
    return false;
  }
  if (message) {
    if (log) ports.notifications.addLog(message, '成功');
    else ports.notifications.display(message, '成功');
  }
  ports.inventory.refresh();
  ports.equipment.refresh();
  ports.effects.draw();
  return true;
}

function notifyNoTarget(ports, message) {
  ports.notifications.display(message, '警告');
  return false;
}

export function useMoltenBucket(item, actor, ports) {
  requireActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;
  const x = actor.position.x;
  const y = actor.position.y;
  const cell = cellAt(ports, x, y);
  if (!cell) return false;
  const before = snapshotCells(ports, [{ x, y }]);
  const timers = ports.world.snapshotTimers?.();
  cell.环境 = ports.data.environment.magma;
  new ports.types.magma({ x, y, 强化: item.强化 });
  if (replaceWithEmptyBucket(item, actor, ports, '你倒出了岩浆。', true)) return true;
  restoreCells(before);
  ports.world.restoreTimers?.(timers);
  return false;
}

export function useWaterBucket(item, actor, ports) {
  requireActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;
  const positions = reachable(ports, actor, 2 + (item.强化 ? 1 : 0));
  const before = snapshotCells(ports, positions);
  const timers = ports.world.snapshotTimers?.();
  let placed = false;
  for (const pos of positions) {
    const cell = cellAt(ports, pos.x, pos.y);
    if (!cell) continue;
    const object = cell.关联物品;
    if (object instanceof ports.types.fireItem) {
      object.熄灭();
      ports.notifications.addLog('火焰被水浇灭了。', '信息');
      placed = true;
    }
    if (isFloorCell(cell, ports) && (!cell.环境 || cell.环境 === ports.data.environment.grass)) {
      cell.环境 = ports.world.weather.includes('严寒')
        ? ports.data.environment.ice
        : ports.data.environment.water;
      placed = true;
    }
  }
  if (!placed) return notifyNoTarget(ports, '周围没有可以倒水的地方。');
  if (replaceWithEmptyBucket(item, actor, ports, '你倒出了水，制造了一片水域。')) return true;
  restoreCells(before);
  ports.world.restoreTimers?.(timers);
  return false;
}

export function useIceBucket(item, actor, ports) {
  requireActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;
  const positions = reachable(ports, actor, 2 + (item.强化 ? 1 : 0));
  const before = snapshotCells(ports, positions);
  const timers = ports.world.snapshotTimers?.();
  let placed = false;
  for (const pos of positions) {
    const cell = cellAt(ports, pos.x, pos.y);
    if (!cell) continue;
    const object = cell.关联物品;
    if (object instanceof ports.types.fireItem || object instanceof ports.types.magma) {
      if (ports.world.removeNativeItem) ports.world.removeNativeItem(pos.x, pos.y, object);
      else object.移除自身();
      if (cell.环境 === ports.data.environment.magma) cell.环境 = null;
      ports.placement.placeItem(new ports.types.obsidian({}), pos.x, pos.y);
      ports.notifications.addLog('冰与火碰撞，生成了黑曜石！', '信息');
      placed = true;
    }
    if (
      isFloorCell(cell, ports) &&
      (!cell.环境 || cell.环境 === ports.data.environment.water || cell.环境 === ports.data.environment.grass)
    ) {
      cell.环境 = item.强化 ? ports.data.environment.bloodIce : ports.data.environment.ice;
      placed = true;
    }
  }
  if (!placed) return notifyNoTarget(ports, '周围没有可以倒冰的地方。');
  if (replaceWithEmptyBucket(item, actor, ports, item.强化 ? '你倒出了血冰。' : '你倒出了冰块。'))
    return true;
  restoreCells(before);
  ports.world.restoreTimers?.(timers);
  return false;
}

export function useBloodWaterBucket(item, actor, ports) {
  requireActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;
  const x = actor.position.x;
  const y = actor.position.y;
  const cell = cellAt(ports, x, y);
  if (!isFloorCell(cell, ports)) return false;
  if (cell.环境 && cell.环境 !== ports.data.environment.grass && cell.环境 !== ports.data.environment.water) {
    return notifyNoTarget(ports, '这里无法倒出血水。');
  }
  const before = snapshotCells(ports, [{ x, y }]);
  cell.环境 = ports.data.environment.bloodWater;
  if (replaceWithEmptyBucket(item, actor, ports, '你倒出了血水。', true)) return true;
  restoreCells(before);
  return false;
}

export function useEmptyBucket(item, actor, ports) {
  requireActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;
  const positions = reachable(ports, actor, 1 + (item.强化 ? 1 : 0));
  const water = positions.filter((p) =>
    [ports.data.environment.water, ports.data.environment.potionWater].includes(
      cellAt(ports, p.x, p.y)?.环境,
    ),
  );
  const magma = positions.filter((p) => cellAt(ports, p.x, p.y)?.环境 === ports.data.environment.magma);
  const bloodWater = positions.filter(
    (p) => cellAt(ports, p.x, p.y)?.环境 === ports.data.environment.bloodWater,
  );
  const ice = positions.filter((p) =>
    [ports.data.environment.ice, ports.data.environment.bloodIce].includes(cellAt(ports, p.x, p.y)?.环境),
  );
  if (!water.length && !magma.length && !ice.length && !bloodWater.length)
    return notifyNoTarget(ports, '附近没有液体可以收集。');

  const durability = item.自定义数据.get('耐久') - 1;
  item.自定义数据.set('耐久', durability);
  if (durability <= 0) {
    ports.notifications.display('桶已经损坏了！', '错误');
    if (!ports.inventory.destroy(actor, item.唯一标识, true)) {
      item.自定义数据.set('耐久', durability + 1);
      ports.notifications.display('桶损坏处理失败，耐久已恢复。', '错误');
      ports.inventory.refresh();
      ports.equipment.refresh();
      return false;
    }
    ports.inventory.refresh();
    ports.equipment.refresh();
    return false;
  }

  let selected;
  let message;
  let source;
  if (bloodWater.length) {
    selected = new ports.types.bloodWaterBucket({
      强化: item.强化,
      数据: { 耐久: durability, 原耐久: item.自定义数据.get('原耐久') },
    });
    message = '成功收集了血水，你现在有了一个血水桶！';
    source = bloodWater;
  } else if (magma.length) {
    selected = new ports.types.magmaBucket({
      强化: item.强化,
      数据: { 耐久: durability, 原耐久: item.自定义数据.get('原耐久') },
    });
    message = '成功收集了岩浆，你现在有了一个岩浆桶！';
    source = magma;
  } else if (water.length) {
    selected = new ports.types.waterBucket({
      强化: item.强化,
      数据: { 耐久: durability, 原耐久: item.自定义数据.get('原耐久') },
    });
    message = '成功收集了水，你现在有了一个水桶！';
    source = water;
  } else {
    selected = new ports.types.iceBucket({
      强化: item.强化,
      数据: { 耐久: durability, 原耐久: item.自定义数据.get('原耐久') },
    });
    message = '成功收集了冰块，你现在有了一个冰桶！';
    source = ice;
  }
  const sourceBefore = snapshotCells(ports, source);
  for (const pos of source) {
    const cell = cellAt(ports, pos.x, pos.y);
    cell.环境 = source === bloodWater ? ports.data.environment.water : null;
  }
  if (!ports.inventory.replace(actor, item, selected)) {
    item.自定义数据.set('耐久', durability + 1);
    restoreCells(sourceBefore);
    ports.notifications.display(`背包已满，无法获得${selected.名称}！`, '错误');
    return false;
  }
  ports.notifications.display(message, '成功');
  ports.inventory.refresh();
  ports.equipment.refresh();
  ports.effects.draw();
  return true;
}

export function usePotionBucket(item, actor, ports) {
  requireActor(actor, ports);
  if (item.堆叠数量 <= 0) return false;
  const positions = reachable(ports, actor, 1);
  const before = snapshotCells(ports, positions);
  const timers = ports.world.snapshotTimers?.();
  let placed = false;
  for (const pos of positions) {
    const cell = cellAt(ports, pos.x, pos.y);
    if (!isFloorCell(cell, ports)) continue;
    if (cell.环境 === ports.data.environment.magma || cell.关联物品 instanceof ports.types.magma) {
      if (cell.关联物品) ports.world.removeItemAt(pos.x, pos.y, cell.关联物品);
      cell.环境 = null;
      cell.关联物品 = null;
      const obsidian = new ports.types.obsidian({});
      if (ports.placement.placeItem(obsidian, pos.x, pos.y)) {
        ports.world.timers.push(obsidian);
        ports.notifications.addLog('药水与岩浆碰撞，凝固成了黑曜石！', '信息');
      }
      placed = true;
      continue;
    }
    if ([ports.data.environment.ice, ports.data.environment.bloodIce].includes(cell.环境)) continue;
    if (
      (!cell.环境 ||
        [
          ports.data.environment.water,
          ports.data.environment.grass,
          ports.data.environment.bloodWater,
        ].includes(cell.环境)) &&
      !placed
    ) {
      const potionData = {
        药水效果: item.自定义数据.get('药水效果') ?? '治疗',
        药水颜色: item.自定义数据.get('药水颜色') ?? '#ff0000',
        药水图标: item.自定义数据.get('药水图标') ?? '治',
        药水持续: item.自定义数据.get('药水持续') ?? 5,
        药水强度: item.自定义数据.get('药水强度') ?? 1,
      };
      const previousEnvironment = cell.环境;
      const previousPotionData = cell.药水数据;
      cell.药水数据 = potionData;
      cell.环境 = ports.data.environment.potionWater;
      const liquid = new ports.types.potionLiquid({
        强化: item.强化,
        颜色索引: item.颜色索引,
        药水数据: potionData,
      });
      if (!ports.placement.placeItem(liquid, pos.x, pos.y)) {
        // An occupied cell must not consume the bucket or leave a coordinate-less emitter.
        cell.环境 = previousEnvironment;
        cell.药水数据 = previousPotionData;
        ports.world.timers = ports.world.timers.filter((timer) => timer !== liquid);
        continue;
      }
      placed = true;
      continue;
    }
  }
  if (!placed) return notifyNoTarget(ports, '周围没有可以倒药水的地方。');
  const effect = item.自定义数据.get('药水效果');
  ports.notifications.addLog(`你倒出了${effect}药水。`, '成功');
  if (replaceWithEmptyBucket(item, actor, ports, null)) return true;
  restoreCells(before);
  ports.world.restoreTimers?.(timers);
  return false;
}

export function updatePotionLiquid(item, ports) {
  let count = item.自定义数据.get('扩散计数') + 1;
  item.自定义数据.set('扩散计数', count);
  if (count % item.自定义数据.get('扩散间隔') !== 0) return;
  const maxDistance = item.自定义数据.get('最大扩散距离');
  let currentDistance = item.自定义数据.get('当前扩散距离');
  if (currentDistance < maxDistance) item.自定义数据.set('当前扩散距离', ++currentDistance);
  const queue = [{ x: item.x, y: item.y, distance: 0 }];
  const visited = new Set([`${item.x},${item.y}`]);
  const source = cellAt(ports, item.x, item.y);
  if (source) {
    source.环境 = ports.data.environment.potionWater;
    source.药水数据 = item.自定义数据.get('药水数据');
  }
  while (queue.length) {
    const current = queue.shift();
    if (current.distance >= currentDistance) continue;
    for (const [dx, dy] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]) {
      const x = current.x + dx;
      const y = current.y + dy;
      const key = `${x},${y}`;
      if (x < 0 || x >= ports.world.size || y < 0 || y >= ports.world.size || visited.has(key)) continue;
      const neighbor = cellAt(ports, x, y);
      if (!neighbor) continue;
      if (
        [ports.data.cellType.wall, ports.data.cellType.lockedDoor, ports.data.cellType.door].includes(
          neighbor.背景类型,
        )
      )
        continue;
      if (
        [
          ports.data.environment.ice,
          ports.data.environment.bloodIce,
          ports.data.environment.water,
          ports.data.environment.bloodWater,
        ].includes(neighbor.环境)
      )
        continue;
      visited.add(key);
      if (neighbor.环境 === ports.data.environment.magma || neighbor.关联物品 instanceof ports.types.magma) {
        if (neighbor.关联物品) ports.world.removeItemAt(x, y, neighbor.关联物品);
        neighbor.环境 = null;
        const obsidian = new ports.types.obsidian({});
        if (ports.placement.placeItem(obsidian, x, y)) {
          ports.world.timers.push(obsidian);
          ports.notifications.addLog('药水与岩浆碰撞，凝固成了黑曜石！', '信息');
        }
        continue;
      }
      neighbor.环境 = ports.data.environment.potionWater;
      neighbor.药水数据 = item.自定义数据.get('药水数据');
      queue.push({ x, y, distance: current.distance + 1 });
    }
  }
}
