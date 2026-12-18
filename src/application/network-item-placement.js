import { createNetworkItemPlacementAction } from '../features/network/item-placement.js';
import { projectVisibleSniperTarget } from '../ui/items/sniper-targeting.js';
import { getLocalActor } from './actor-directory.js';
import { getItemOwner } from '../features/items/ownership.js';
import { isNativePortableObstacle } from './world-actor-obstacles.js';
import { markPlacement } from '../ui/items/target-indicator.js';

const pending = new WeakMap(),
  watched = new WeakSet(),
  latest = new WeakMap();
function clear(runtime, actor) {
  if (pending.get(actor)?.runtime !== runtime) return;
  pending.delete(actor);
  actor.isPlacingObstacle = false;
  markPlacement(actor, null);
}
export function cancelNetworkItemPlacement(runtime) {
  clear(runtime, getLocalActor(runtime));
  latest.delete(runtime);
}
function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = ['protocol:reset', 'protocol:snapshot'].map((event) =>
    runtime.events?.on?.(event, () => cancelNetworkItemPlacement(runtime)),
  );
  off.push(
    runtime.events?.on?.('protocol:rejected', ({ seq }) => {
      const record = pending.get(getLocalActor(runtime));
      if (record?.runtime === runtime && record.seq === seq) {
        record.seq = null;
        record.worldSeen = record.selfSeen = false;
      }
    }),
  );
  runtime.onDispose?.(() => {
    cancelNetworkItemPlacement(runtime);
    for (const stop of off) stop?.();
    watched.delete(runtime);
  });
}
function source(runtime, actor, id) {
  return [...actor.inventory.values()].find((item) => String(item.唯一标识) === id);
}
function current(record) {
  const { runtime, actor, session, protocol, world } = record;
  const item = source(runtime, actor, record.itemId);
  return (
    actor === getLocalActor(runtime) &&
    runtime.state.network?.联机模式 &&
    runtime.session === session &&
    session.ready !== false &&
    session.protocol === protocol &&
    protocol.enabled &&
    runtime.state.world === world &&
    world.当前层数 === record.floor &&
    actor.isPlacingObstacle &&
    actor.attributes.当前生命值 > 0 &&
    actor.attributes.允许移动 === 0 &&
    isNativePortableObstacle(runtime, item) &&
    !item.是否隐藏 &&
    Number.isSafeInteger(item.堆叠数量) &&
    item.堆叠数量 > 0 &&
    (!getItemOwner(item) || getItemOwner(item) === actor)
  );
}
/** V1 keeps its original item ID message. V2 requires an owner-bound host placement quote. */
export function beginLocalNetworkItemPlacement(runtime, actor, itemId, data = null) {
  if (actor !== getLocalActor(runtime) || runtime.session?.ready === false) return false;
  const session = runtime.session,
    protocol = session?.protocol;
  if (!protocol?.enabled) {
    pending.set(actor, { runtime, actor, itemId, legacy: true });
    actor.isPlacingObstacle = true;
    markPlacement(actor, itemId);
    watch(runtime);
    return true;
  }
  if (
    !runtime.state.network?.联机模式 ||
    typeof itemId !== 'string' ||
    typeof data?.sessionId !== 'string' ||
    !/^placement:[1-9][0-9]*$/.test(data.sessionId) ||
    data.sessionId.length > 256 ||
    data.floor !== runtime.state.world.当前层数
  )
    return false;
  const version = Number(data.sessionId.slice('placement:'.length)),
    seen = latest.get(runtime);
  if (
    !Number.isSafeInteger(version) ||
    (seen?.session === session &&
      seen.protocol === protocol &&
      (version < seen.version ||
        (version === seen.version && pending.get(actor)?.sessionId !== data.sessionId)))
  )
    return false;
  const record = {
    runtime,
    actor,
    itemId,
    session,
    protocol,
    world: runtime.state.world,
    floor: data.floor,
    sessionId: data.sessionId,
    seq: null,
    dispatching: false,
    worldSeen: false,
    selfSeen: false,
  };
  const previous = pending.get(actor),
    flag = actor.isPlacingObstacle;
  actor.isPlacingObstacle = true;
  if (!current(record)) {
    actor.isPlacingObstacle = flag;
    return false;
  }
  if (previous?.runtime === runtime && previous.sessionId === record.sessionId) return true;
  pending.set(actor, record);
  markPlacement(actor, itemId);
  latest.set(runtime, { session, protocol, version });
  watch(runtime);
  return true;
}
export function openNetworkObstaclePlacement(runtime, data) {
  const actor = getLocalActor(runtime),
    record = pending.get(actor);
  if (data.closed === true) {
    if (record?.runtime !== runtime || record.sessionId !== data.sessionId) return false;
    clear(runtime, actor);
    return true;
  }
  return beginLocalNetworkItemPlacement(runtime, actor, data.id, data);
}
/** An ACK alone cannot stand in for the placed world object and consumed private inventory. */
export function refreshNetworkItemPlacement(runtime, message) {
  const actor = getLocalActor(runtime),
    record = pending.get(actor);
  if (!record || record.runtime !== runtime || record.legacy) return;
  if (!current(record)) {
    clear(runtime, actor);
    return;
  }
  if (record.seq == null || !Number.isSafeInteger(message?.ackSeq) || message.ackSeq < record.seq) return;
  record.worldSeen ||= !!message.world;
  record.selfSeen ||= !!message.self?.items || Array.isArray(message.self?.inventory);
  if (record.worldSeen && record.selfSeen) clear(runtime, actor);
}

/** True means the placement click was handled, not that the authority accepted the intent.
 * Failed sends keep selection; consuming the click prevents a fallthrough into offline placement.
 */
export function placeLocalNetworkItem(runtime, actor, clientX, clientY) {
  if (actor !== getLocalActor(runtime)) return false;
  const record = pending.get(actor);
  if (record?.runtime !== runtime) {
    if (actor.isPlacingObstacle && runtime.state.network?.联机模式 && runtime.session?.protocol?.enabled) {
      actor.isPlacingObstacle = false;
      return true;
    }
    return false;
  }
  if (record.legacy) {
    if (runtime.session?.ready === false) return true;
    const action = createNetworkItemPlacementAction(actor, clientX, clientY, {
      pendingItemId: record.itemId,
      online: runtime.state.network.联机模式,
      canvas: runtime.view.canvas,
      viewportOffsetX: runtime.state.render.视口偏移X,
      viewportOffsetY: runtime.state.render.视口偏移Y,
      cellSize: runtime.state.game.单元格大小,
    });
    if (!action) return false;
    if (runtime.session.send('playerAction', action) !== false) clear(runtime, actor);
    return true;
  }
  if (!current(record)) {
    clear(runtime, actor);
    return true;
  }
  if (record.dispatching || record.seq != null) return true;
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
  if (
    !target ||
    target.x < 0 ||
    target.y < 0 ||
    target.x >= record.world.地牢大小 ||
    target.y >= record.world.地牢大小 ||
    !current(record)
  )
    return true;
  record.dispatching = true;
  record.seq = record.protocol.lastSeq + 1;
  try {
    const accepted =
      record.session.send('playerAction', {
        type: 'placeItemAction',
        id: record.itemId,
        sessionId: record.sessionId,
        floor: record.floor,
        ...target,
      }) !== false;
    if (pending.get(actor) === record) record.seq = accepted ? record.protocol.lastSeq : null;
  } catch (error) {
    if (pending.get(actor) === record) record.seq = null;
    throw error;
  } finally {
    record.dispatching = false;
  }
  return true;
}
