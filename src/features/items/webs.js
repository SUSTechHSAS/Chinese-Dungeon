import { assertItemOwner } from './ownership.js';

function actorCapability(ports) {
  // Production adapters expose this object as `actor`; focused ports may use
  // the explicit `actorCapabilities` name. Never treat the actor context
  // itself as a capability just because it is present on the ports object.
  return ports.actorCapabilities ?? ports.actor;
}

function requireActor(actor, ports) {
  const capability = actorCapability(ports);
  if (!actor || !capability || typeof capability.assertActor !== 'function')
    throw new TypeError('Web item operation requires an explicit actor');
  capability.assertActor(actor);
  return capability;
}

function cellAt(item, ports) {
  return ports.world.dungeon[item.y]?.[item.x] ?? null;
}

/** Shared world cleanup for both web traps. The cell identity guard is intentional. */
export function removeWebItem(item, ports) {
  const cell = cellAt(item, ports);
  if (cell?.关联物品 === item) {
    cell.关联物品 = null;
    if (cell.类型 === ports.data.itemCellType) cell.类型 = null;
  }
  ports.world.timers = ports.world.timers.filter((timer) => timer !== item);
  return true;
}

/** Register a web only once, retaining the editor-only player-placement marker. */
export function initializeWebItem(item, configuration, ports) {
  if (ports.world.timers.some((timer) => timer.唯一标识 === item.唯一标识)) return;
  if (ports.world.gameState === '地图编辑器') {
    if (configuration?.玩家放置) item.玩家放置 = configuration.玩家放置;
    return;
  }
  ports.world.timers.push(item);
}

export function updateWebItem(item, ports) {
  const remaining = item.自定义数据.get('倒计时') - 1;
  item.自定义数据.set('倒计时', remaining);
  if (remaining <= 0) {
    if (typeof item.移除自身 === 'function') Reflect.apply(item.移除自身, item, []);
    else removeWebItem(item, ports);
  }
}

/** Player contact is actor-owned; non-player contact keeps the frozen cleanup-only branch. */
export function collectWebItem(enterer, item, actor, ports) {
  if (enterer === '玩家') {
    const capability = requireActor(actor, ports);
    assertItemOwner(actor, item);
    if (typeof capability.applyPlayerSnare !== 'function')
      throw new TypeError('Web item operation requires a player-status capability');
    capability.applyPlayerSnare(actor, item.自定义数据.get('牵制回合'));
  }
  if (typeof item.移除自身 === 'function') Reflect.apply(item.移除自身, item, []);
  else removeWebItem(item, ports);
  return false;
}

/** Fish-net traps affect ordinary monsters only; ghosts and other enterers are ignored. */
export function collectFishingNetTrap(enterer, item, ports) {
  if (
    enterer instanceof ports.types.monster &&
    !(ports.types.ghostMonster && enterer instanceof ports.types.ghostMonster)
  ) {
    new ports.types.statusEffect(
      '牵制',
      '#FFFFFF',
      '网',
      item.自定义数据.get('牵制回合'),
      null,
      null,
      enterer,
    );
    ports.notifications.addLog(`${enterer.类型} 被渔网缠住了！`, '信息');
    if (typeof item.移除自身 === 'function') Reflect.apply(item.移除自身, item, []);
    else removeWebItem(item, ports);
  }
  return false;
}

export function updateFishingNetTrap() {}

/** Place the frozen 2x2 net footprint and settle inventory after the first success. */
export function useFishingNet(actor, item, ports) {
  const capability = requireActor(actor, ports);
  assertItemOwner(actor, item);
  if (item.堆叠数量 <= 0) return false;

  const offsets = [
    { dx: 0, dy: 0 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: 1, dy: 1 },
  ];
  let placedCount = 0;
  for (const { dx, dy } of offsets) {
    const x = actor.position.x + dx;
    const y = actor.position.y + dy;
    if (!ports.placement.isAvailable(actor, x, y, false)) continue;
    const trap = ports.types.createNetTrap(actor, {});
    if (ports.placement.placeItem(trap, x, y)) placedCount++;
  }

  if (placedCount <= 0) {
    capability.notify(actor, '无法在此处放置渔网。', '错误');
    return false;
  }

  item.堆叠数量--;
  if (item.堆叠数量 <= 0) capability.inventory.destroy(actor, item.唯一标识, true);
  capability.notify(actor, `成功放置了 ${placedCount} 格渔网！`, '成功');
  capability.inventory.refresh(actor);
  capability.equipment.refresh(actor);
  capability.render();
  return true;
}
