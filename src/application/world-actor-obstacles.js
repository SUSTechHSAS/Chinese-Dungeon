import { ActorDirectory } from '../core/player-directory.js';
import { markPlacement } from '../ui/items/target-indicator.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { getItemOwner, releaseItemContext } from '../features/items/ownership.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { runActorInventoryOperation } from './player-items.js';
import { projectVisibleSniperTarget } from '../ui/items/sniper-targeting.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';

const sessions = new WeakMap(),
  sequences = new WeakMap(),
  active = new WeakSet(),
  watched = new WeakSet();
const positive = (value) => Number.isSafeInteger(value) && value > 0;
const owned = (actor, item) => !getItemOwner(item) || getItemOwner(item) === actor;
const registered = (runtime, actor) =>
  actor &&
  runtime.players instanceof ActorDirectory &&
  (actor === getLocalActor(runtime) || isWorldActor(runtime, actor));

function native(runtime, item, name, method) {
  const prototype = runtime.types[name]?.prototype,
    base = runtime.types.物品?.prototype;
  return (
    !!item &&
    !!prototype &&
    !!base &&
    Object.getPrototypeOf(item) === prototype &&
    item[method] === prototype[method] &&
    item.安全销毁 === base.安全销毁 &&
    item.取消装备 === base.取消装备
  );
}
export const isNativePortableObstacle = (runtime, item) => native(runtime, item, '便携障碍物', '使用');
export const isNativePlacedObstacle = (runtime, item) => native(runtime, item, '已放置的障碍物', '尝试互动');
export const isWorldObstacleBusy = (runtime) => active.has(runtime);
export const hasActorObstaclePlacement = (runtime, actor) => sessions.get(actor)?.runtime === runtime;

function publish(session, data) {
  try {
    session.runtime.events?.emit?.('actor:interaction', { id: session.actor.id, data });
  } catch (error) {
    session.runtime.platform?.console?.warn?.('Obstacle presentation observer failed', error);
  }
}
function notice(runtime, actor, message, level = '信息') {
  try {
    if (actor === getLocalActor(runtime)) runtime.rules.notifications.显示通知.call(void 0, message, level);
    else runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
  } catch (error) {
    runtime.platform?.console?.warn?.('Obstacle notification observer failed', error);
  }
}
function refresh(runtime, actor) {
  if (actor !== getLocalActor(runtime)) return;
  runtime.rules.inventory.更新背包显示.call(void 0);
  runtime.rules.equipment.更新装备显示.call(void 0);
}
function finish(session) {
  if (sessions.get(session.actor) !== session) return;
  sessions.delete(session.actor);
  if (session.actor.inventory === session.inventory && session.actor.attributes === session.attributes)
    session.actor.isPlacingObstacle = false;
  markPlacement(session.actor, null);
  publish(session, { type: 'placement', sessionId: session.sessionId, closed: true });
}
export function cancelActorObstaclePlacement(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime && !active.has(runtime)) finish(session);
}
function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const directory = runtime.players;
  const off = [
    directory.onRemove((actor) => cancelActorObstaclePlacement(runtime, actor)),
    runtime.events?.on?.('actor:down', ({ id }) => {
      if (directory.has(id)) cancelActorObstaclePlacement(runtime, directory.require(id));
    }),
    runtime.events?.on?.('team:arrived', () => {
      for (const actor of directory.list()) cancelActorObstaclePlacement(runtime, actor);
    }),
  ];
  runtime.onDispose?.(() => {
    for (const actor of directory.list()) cancelActorObstaclePlacement(runtime, actor);
    for (const stop of off) stop?.();
    watched.delete(runtime);
  });
}
function capture(runtime, actor) {
  const world = runtime.state.world;
  return {
    runtime,
    actor,
    world,
    dungeon: world.地牢,
    floor: world.当前层数,
    nativeHost: runtime.nativeHost,
    inventory: actor.inventory,
    equipment: actor.equipment,
    attributes: actor.attributes,
    position: actor.position,
    x: actor.position.x,
    y: actor.position.y,
  };
}
function sameGraph(record) {
  const { runtime, actor, world } = record;
  return (
    registered(runtime, actor) &&
    runtime.nativeHost === record.nativeHost &&
    !runtime.state.network?.联机模式 &&
    runtime.state.world === world &&
    world.地牢 === record.dungeon &&
    world.当前层数 === record.floor &&
    actor.inventory === record.inventory &&
    actor.equipment === record.equipment &&
    actor.attributes === record.attributes &&
    actor.position === record.position &&
    actor.position.x === record.x &&
    actor.position.y === record.y
  );
}
function movementReady(runtime, actor) {
  const directory = runtime.players;
  const ordinaryLocal =
    directory instanceof ActorDirectory &&
    directory.localIsObserver !== true &&
    directory.local === actor &&
    !runtime.nativeHost;
  const count = actor.attributes.允许移动;
  // A single-player inventory owns a pause counter, not an authority action lock.
  return ordinaryLocal ? Number.isSafeInteger(count) && count >= 0 : count === 0;
}
function standing(record) {
  return (
    sameGraph(record) && record.actor.attributes.当前生命值 > 0 && movementReady(record.runtime, record.actor)
  );
}
function sourceCurrent(session) {
  const { actor, item } = session;
  return (
    sessions.get(actor) === session &&
    standing(session) &&
    actor.isPlacingObstacle &&
    isNativePortableObstacle(session.runtime, item) &&
    owned(actor, item) &&
    actor.inventory.get(session.id) === item &&
    item.唯一标识 === session.id &&
    item.自定义数据 === session.data &&
    item.强化 === session.enhanced &&
    item.堆叠数量 === session.quantity &&
    positive(item.堆叠数量) &&
    !item.是否隐藏
  );
}
function view(session) {
  return {
    type: 'placement',
    kind: 'portableObstacle',
    id: String(session.id),
    sessionId: session.sessionId,
    floor: session.floor,
  };
}
export function getActorObstaclePlacement(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime !== runtime || active.has(runtime)) return null;
  if (!sourceCurrent(session)) {
    finish(session);
    return null;
  }
  return view(session);
}
export function sweepActorObstaclePlacement(runtime, actor) {
  const session = sessions.get(actor);
  if (session?.runtime === runtime && !active.has(runtime) && !sourceCurrent(session)) finish(session);
}
export function beginActorObstaclePlacement(runtime, actor, item) {
  if (
    !registered(runtime, actor) ||
    runtime.state.network?.联机模式 ||
    active.has(runtime) ||
    !isNativePortableObstacle(runtime, item) ||
    !owned(actor, item) ||
    item.是否隐藏 ||
    item.唯一标识 == null ||
    actor.inventory.get(item.唯一标识) !== item ||
    !(item.自定义数据 instanceof Map) ||
    !positive(item.堆叠数量) ||
    !(actor.attributes.当前生命值 > 0) ||
    !movementReady(runtime, actor)
  )
    return { used: false, code: 'INVALID_ITEM' };
  const previous = sessions.get(actor);
  if (previous?.runtime === runtime) {
    finish(previous);
    if (previous.item === item) return { used: false, cancelled: true };
  }
  const next = (sequences.get(runtime) ?? 0) + 1;
  if (!Number.isSafeInteger(next)) return { used: false, code: 'EXHAUSTED' };
  sequences.set(runtime, next);
  const session = {
    ...capture(runtime, actor),
    item,
    id: item.唯一标识,
    data: item.自定义数据,
    quantity: item.堆叠数量,
    enhanced: item.强化,
    sessionId: 'placement:' + next,
  };
  if (actor !== getLocalActor(runtime))
    adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
  actor.isPlacingObstacle = true;
  sessions.set(actor, session);
  markPlacement(actor, session.id);
  watch(runtime);
  publish(session, view(session));
  notice(runtime, actor, '请在地图上选择一个位置放置障碍物。');
  return { used: true, placement: view(session) };
}
export function closeActorObstaclePlacement(runtime, actor, request) {
  const session = sessions.get(actor);
  if (
    active.has(runtime) ||
    session?.runtime !== runtime ||
    request?.sessionId !== session.sessionId ||
    request.accept !== false
  )
    return { used: false };
  finish(session);
  return { used: true, cancelled: true };
}

function snapshotInventory(actor) {
  return [...actor.inventory].map(([id, item]) => ({ id, item, count: item.堆叠数量 }));
}
function restoreInventory(record, before, created) {
  if (!sameGraph(record)) return false;
  for (const [id, item] of record.inventory)
    if (item === created && !before.some((entry) => entry.item === item)) {
      record.inventory.delete(id);
      releaseItemContext(item, record.actor);
    }
  for (const entry of before) {
    if (
      !owned(record.actor, entry.item) ||
      entry.item.唯一标识 !== entry.id ||
      (record.inventory.has(entry.id) && record.inventory.get(entry.id) !== entry.item)
    )
      return false;
    entry.item.堆叠数量 = entry.count;
    record.inventory.set(entry.id, entry.item);
  }
  const ids = new Set(before.map((entry) => entry.id)),
    extra = [...record.inventory].filter(([id]) => !ids.has(id));
  record.inventory.clear();
  for (const entry of before) record.inventory.set(entry.id, entry.item);
  for (const [id, item] of extra) record.inventory.set(id, item);
  return true;
}
function available(session, x, y, cell) {
  const { runtime, dungeon } = session;
  const clear = () =>
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < session.world.地牢大小 &&
    y < session.world.地牢大小 &&
    !!cell &&
    dungeon[y]?.[x] === cell &&
    !cell.关联物品 &&
    !cell.关联怪物 &&
    !runtime.players
      .list()
      .some(
        (body) =>
          (isWorldActorPresent(runtime, body) && body.position.x === x && body.position.y === y) ||
          body.activePets.some(
            (pet) => isWorldActorPetPresent(runtime, body, pet) && pet.x === x && pet.y === y,
          ),
      );
  return clear() && runtime.rules.placement.位置是否可用.call(void 0, x, y) && clear();
}

/** A one-shot host quote names the exact private stack; coordinates never select or create inventory. */
export function placeActorObstacle(runtime, actor, request) {
  const session = sessions.get(actor);
  if (
    active.has(runtime) ||
    session?.runtime !== runtime ||
    request?.sessionId !== session.sessionId ||
    request.id !== String(session.id) ||
    request.floor !== session.floor
  )
    return { used: false, code: 'STALE_PLACEMENT' };
  if (!sourceCurrent(session)) {
    finish(session);
    return { used: false, code: 'EXPIRED' };
  }
  const { x, y } = request;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return { used: false, code: 'INVALID_TARGET' };
  const cell = session.dungeon[y]?.[x];
  let placed,
    committed = false;
  const beforeCell = cell && { 类型: cell.类型, 关联物品: cell.关联物品, 颜色索引: cell.颜色索引 };
  const before = snapshotInventory(actor),
    dataEntries = [...session.data],
    slots = [...session.equipment];
  const flags = { 已装备: session.item.已装备, 装备槽位: session.item.装备槽位 };
  const rollback = () => {
    if (!sameGraph(session)) return;
    if (cell && session.dungeon[y]?.[x] === cell && cell.关联物品 === placed) Object.assign(cell, beforeCell);
    const item = session.item;
    if (!owned(actor, item) || (item.唯一标识 !== session.id && item.唯一标识 !== null)) return;
    if (item.自定义数据 !== session.data) return;
    if (item.唯一标识 === null) {
      item.唯一标识 = session.id;
      session.data.clear();
      for (const [key, value] of dataEntries) session.data.set(key, value);
    }
    Object.assign(item, flags);
    for (const [slot, value] of slots)
      if (value === item && (!session.equipment.has(slot) || session.equipment.get(slot) === item))
        session.equipment.set(slot, item);
    restoreInventory(session, before);
  };
  active.add(runtime);
  try {
    if (!available(session, x, y, cell) || !sourceCurrent(session))
      return { used: false, code: 'INVALID_TARGET' };
    placed = new runtime.types.已放置的障碍物({ 强化: session.enhanced });
    if (
      !sourceCurrent(session) ||
      !isNativePlacedObstacle(runtime, placed) ||
      !available(session, x, y, cell) ||
      !sourceCurrent(session)
    )
      return { used: false, code: 'EXPIRED' };
    const accepted = runtime.rules.placement.放置物品到单元格.call(void 0, placed, x, y);
    if (
      !accepted ||
      !sourceCurrent(session) ||
      session.dungeon[y]?.[x] !== cell ||
      cell.关联物品 !== placed ||
      placed.x !== x ||
      placed.y !== y
    ) {
      rollback();
      return { used: false, code: 'PLACEMENT_REFUSED' };
    }
    session.item.堆叠数量--;
    if (session.quantity === 1) {
      runActorInventoryOperation(runtime, actor, 'destroyItem', session.id, true);
      if (session.inventory.get(session.id) === session.item || session.item.唯一标识 !== null) {
        rollback();
        return { used: false, code: 'CONSUMPTION_REFUSED' };
      }
    }
    if (!standing(session) || session.dungeon[y]?.[x] !== cell || cell.关联物品 !== placed) {
      rollback();
      finish(session);
      return { used: false, code: 'EXPIRED' };
    }
    committed = true;
    if (session.quantity === 1) releaseItemContext(session.item, actor);
    finish(session);
    refresh(runtime, actor);
    notice(runtime, actor, '成功放置障碍物！', '成功');
    return { used: true, x, y, id: String(placed.唯一标识), remaining: session.quantity - 1 };
  } catch (error) {
    if (!committed) rollback();
    throw error;
  } finally {
    active.delete(runtime);
    if (sessions.get(actor) === session && !sourceCurrent(session)) finish(session);
  }
}

/** Shared obstacles are reclaimable by the living body actually standing on their current cell. */
export function reclaimActorObstacle(runtime, actor, obstacle) {
  if (
    !registered(runtime, actor) ||
    runtime.state.network?.联机模式 ||
    active.has(runtime) ||
    !isNativePlacedObstacle(runtime, obstacle) ||
    !owned(actor, obstacle)
  )
    return { used: false, code: 'INVALID_TARGET' };
  const record = capture(runtime, actor),
    cell = record.dungeon[record.y]?.[record.x];
  const id = obstacle.唯一标识,
    data = obstacle.自定义数据,
    enhanced = obstacle.强化;
  const current = () =>
    standing(record) &&
    cell === record.dungeon[record.y]?.[record.x] &&
    cell?.关联物品 === obstacle &&
    obstacle.x === record.x &&
    obstacle.y === record.y &&
    obstacle.唯一标识 === id &&
    obstacle.自定义数据 === data &&
    obstacle.强化 === enhanced &&
    isNativePlacedObstacle(runtime, obstacle);
  if (!current()) return { used: false, code: 'INVALID_TARGET' };
  const before = snapshotInventory(actor);
  const total = () =>
    [...actor.inventory.values()].reduce(
      (sum, item) =>
        sum + (isNativePortableObstacle(runtime, item) && item.强化 === obstacle.强化 ? item.堆叠数量 : 0),
      0,
    );
  const count = total();
  if (!Number.isSafeInteger(count)) return { used: false, code: 'INVALID_INVENTORY' };
  active.add(runtime);
  let portable,
    committed = false;
  try {
    portable = new runtime.types.便携障碍物({ 数量: 1, 强化: obstacle.强化 });
    if (!current()) return { used: false, code: 'EXPIRED' };
    const collected = runActorInventoryOperation(runtime, actor, 'collectItem', portable, true);
    if (!collected || !current() || total() !== count + 1) {
      restoreInventory(record, before, portable);
      return { used: false, code: 'CAPACITY_OR_EXPIRED' };
    }
    cell.关联物品 = null;
    if (cell.类型 === runtime.data.单元格类型.物品) cell.类型 = null;
    committed = true;
    runtime.rules.renderer.绘制.call(void 0);
    notice(runtime, actor, '成功回收了障碍物！', '成功');
    return { used: true, reclaimed: true };
  } catch (error) {
    if (!committed) restoreInventory(record, before, portable);
    throw error;
  } finally {
    active.delete(runtime);
  }
}

/** null retains the deliberately separate unregistered legacy canvas adapter. */
export function handleLocalObstacleClick(runtime, actor, clientX, clientY) {
  if (!(runtime.players instanceof ActorDirectory)) return null;
  if (actor !== getLocalActor(runtime)) return false;
  const request = getActorObstaclePlacement(runtime, actor);
  if (!request) {
    actor.isPlacingObstacle = false;
    return true;
  }
  const target = projectVisibleSniperTarget(
    {
      canvas: runtime.view.canvas,
      cellSize: runtime.state.game.单元格大小,
      cameraX: runtime.state.render.当前相机X ?? runtime.state.render.视口偏移X,
      cameraY: runtime.state.render.当前相机Y ?? runtime.state.render.视口偏移Y,
    },
    clientX,
    clientY,
  );
  if (!target) return true;
  const result = placeActorObstacle(runtime, actor, { ...request, ...target });
  if (!result.used) notice(runtime, actor, '无法在此处放置障碍物！', '错误');
  return true;
}
