import { getLocalActor } from './actor-directory.js';
import { getWorldFloorEpoch, onWorldFloorEpochChange } from './world-floor-lifetime.js';
import { displayedEquipmentPage } from './network-equipment-page.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import {
  captureItemMovementSourceWithRuntime,
  playCapturedItemMovementAnimationWithRuntime,
} from './item-animation.js';

const controllers = new WeakMap();
const MAX_REQUESTS = 256;
const itemId = (item) => (typeof item?.唯一标识 === 'symbol' ? String(item.唯一标识) : null);

function nativeReady(runtime) {
  return (
    !runtime.disposed &&
    runtime.state.network?.联机模式 === true &&
    runtime.session?.protocol?.enabled === true &&
    runtime.session.ready !== false &&
    runtime.session.transport?.connected !== false &&
    runtime.session.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true
  );
}

function scopeFor(runtime, actor) {
  return {
    state: runtime.state,
    world: runtime.state.world,
    directory: runtime.players,
    actor,
    session: runtime.session,
    protocol: runtime.session?.protocol,
    types: runtime.types,
    data: runtime.data,
    playerId: runtime.state.network.本地玩家ID,
    floor: runtime.state.world.当前层数,
    mode: runtime.state.world.地牢生成方式,
    epoch: getWorldFloorEpoch(runtime),
  };
}

function sameScope(runtime, scope) {
  return (
    nativeReady(runtime) &&
    runtime.state === scope.state &&
    runtime.state.world === scope.world &&
    runtime.players === scope.directory &&
    getLocalActor(runtime) === scope.actor &&
    runtime.session === scope.session &&
    runtime.session.protocol === scope.protocol &&
    runtime.types === scope.types &&
    runtime.data === scope.data &&
    runtime.state.network.本地玩家ID === scope.playerId &&
    runtime.state.world.当前层数 === scope.floor &&
    runtime.state.world.地牢生成方式 === scope.mode &&
    getWorldFloorEpoch(runtime) === scope.epoch
  );
}

function findInventoryItem(actor, id) {
  for (const item of actor.inventory.values()) if (itemId(item) === id) return item;
  return null;
}

function equipmentSlot(equipment, id) {
  let result = null;
  for (const [slot, item] of equipment) {
    if (itemId(item) !== id) continue;
    if (result !== null || !Number.isSafeInteger(slot) || slot <= 0) return undefined;
    result = slot;
  }
  return result;
}

function shownEntry(runtime, container, item) {
  if (!container || item.是否隐藏 || !runtime.platform.document.body?.contains?.(container)) return null;
  const bounds = container.getBoundingClientRect();
  const window = runtime.platform.window;
  for (const element of container.querySelectorAll?.('.物品条目') ?? []) {
    if (element.__物品实例 !== item) continue;
    const icon = element.querySelector('.物品图标');
    if (!icon) continue;
    const rect = icon.getBoundingClientRect();
    if (
      [rect.left, rect.top, rect.width, rect.height].every(Number.isFinite) &&
      rect.width > 0 &&
      rect.height > 0 &&
      rect.left + rect.width > Math.max(0, bounds.left) &&
      rect.top + rect.height > Math.max(0, bounds.top) &&
      rect.left < Math.min(window?.innerWidth ?? Infinity, bounds.left + bounds.width) &&
      rect.top < Math.min(window?.innerHeight ?? Infinity, bounds.top + bounds.height)
    )
      return element;
  }
  return null;
}

function slotElement(runtime, actor, slot) {
  if (
    !Number.isSafeInteger(slot) ||
    !Number.isSafeInteger(actor.equipmentPageSize) ||
    actor.equipmentPageSize <= 0 ||
    Math.floor((slot - 1) / actor.equipmentPageSize) !== displayedEquipmentPage(runtime, actor)
  )
    return null;
  return runtime.platform.document.getElementById(`装备槽${((slot - 1) % actor.equipmentPageSize) + 1}`);
}

function sourceEntry(runtime, actor, item, slot) {
  return shownEntry(
    runtime,
    slot === null
      ? runtime.platform.document.getElementById('背包物品栏')
      : slotElement(runtime, actor, slot),
    item,
  );
}

function stopFlight(flight) {
  try {
    if (flight.stop) flight.stop();
    else flight.source.icon.remove();
  } catch {
    // A decorative tween must never make a committed state/full reset fail.
    try {
      flight.source.icon.remove();
    } catch {}
  }
}

function retire(controller) {
  controller.generation++;
  controller.pending.clear();
  const flights = [...controller.flights];
  controller.flights.clear();
  for (const flight of flights) stopFlight(flight);
}

/** Observe every existing equip entrance after GameSession has stamped its real intent. */
export function installNetworkEquipmentAnimation(runtime) {
  if (controllers.has(runtime)) return;
  const controller = { pending: new Map(), flights: new Set(), generation: 0, disposed: false };
  controllers.set(runtime, controller);
  const off = [];
  const on = (event, listener) => {
    const stop = runtime.events?.on?.(event, listener);
    if (typeof stop === 'function') off.push(stop);
  };
  on('network:outgoing', ({ event, args } = {}) => {
    const packet = args?.[0];
    if (
      controller.disposed ||
      event !== 'playerAction' ||
      packet?.type !== 'equip' ||
      !nativeReady(runtime) ||
      !Number.isSafeInteger(packet.seq) ||
      packet.seq <= 0 ||
      packet.seq !== runtime.session.protocol.lastSeq ||
      runtime.session.protocol.isPending?.(packet.seq) !== true
    )
      return;
    const actor = getLocalActor(runtime),
      item = typeof packet.id === 'string' ? findInventoryItem(actor, packet.id) : null;
    if (!item || !(actor.attributes.当前生命值 > 0)) return;
    for (const [seq, request] of controller.pending)
      if (!sameScope(runtime, request.scope) || !request.scope.protocol.knows?.(seq))
        controller.pending.delete(seq);
    if (controller.pending.size >= MAX_REQUESTS)
      controller.pending.delete(controller.pending.keys().next().value);
    controller.pending.set(packet.seq, {
      packet,
      scope: scopeFor(runtime, actor),
      prototype: Object.getPrototypeOf(item),
      id: packet.id,
    });
  });
  const removeRequest = (event, packet) => {
    if (event !== 'playerAction' || !packet) return;
    const request = controller.pending.get(packet.seq);
    if (request?.packet === packet) controller.pending.delete(packet.seq);
  };
  on('network:dropped', ({ event, args } = {}) => removeRequest(event, args?.[0]));
  on('protocol:rejected', ({ action } = {}) => removeRequest('playerAction', action));
  for (const event of [
    'protocol:reset',
    'protocol:snapshot',
    'protocol:cancelled',
    'session:connecting',
    'session:disconnected',
  ])
    on(event, () => retire(controller));
  on('protocol:gap', (data) => {
    if (data?.full !== false) retire(controller);
  });
  off.push(onWorldFloorEpochChange(runtime, () => retire(controller)));
  runtime.onDispose?.(() => {
    controller.disposed = true;
    retire(controller);
    for (const stop of off) stop();
  });
}

/** Validation precedes this capture. A real before/after placement selects the source, not click timing. */
export function prepareNetworkEquipmentAnimation(
  runtime,
  actor,
  graph,
  self,
  { full, graphChanged, ackSeq },
) {
  const controller = controllers.get(runtime);
  if (!controller || controller.disposed) return null;
  const plan = {
    controller,
    scope: scopeFor(runtime, actor),
    generation: controller.generation,
    full,
    acknowledged: [],
    transitions: [],
    committed: false,
    presented: false,
  };
  if (full || !nativeReady(runtime)) return plan;
  const selected = new Map();
  for (const [seq, request] of controller.pending) {
    if (seq > ackSeq) continue;
    plan.acknowledged.push([seq, request]);
    if (sameScope(runtime, request.scope) && request.scope.protocol.knows?.(seq))
      selected.set(request.id, request);
  }
  if (!graphChanged || self.downed || self.ending?.active || !(self.attributes.当前生命值 > 0)) return plan;
  for (const [id, request] of selected) {
    const before = findInventoryItem(actor, id),
      after = graph.items.get(id);
    if (
      !before ||
      !after ||
      !self.inventory.includes(id) ||
      Object.getPrototypeOf(before) !== request.prototype ||
      Object.getPrototypeOf(after) !== request.prototype
    )
      continue;
    const fromSlot = equipmentSlot(actor.equipment, id),
      toSlot = equipmentSlot(graph.equipment, id);
    // A slot-to-slot reassignment is not a new equip/unequip; never animate a guessed swap.
    if (fromSlot === undefined || toSlot === undefined || (fromSlot === null) === (toSlot === null)) continue;
    let source;
    try {
      const element = sourceEntry(runtime, actor, before, fromSlot);
      source = element ? captureItemMovementSourceWithRuntime(runtime, element) : null;
    } catch {
      // Cosmetic DOM capabilities are not part of native state admission.
      source = null;
    }
    if (source) plan.transitions.push({ id, prototype: request.prototype, fromSlot, toSlot, source });
  }
  return plan;
}

/** Consume confirmed requests with the authoritative commit, even if a later DOM refresh fails. */
export function commitNetworkEquipmentAnimation(runtime, plan) {
  if (!plan || plan.committed) return;
  plan.committed = true;
  const { controller } = plan;
  if (plan.full) {
    retire(controller);
    return;
  }
  for (const [seq, request] of plan.acknowledged)
    if (controller.pending.get(seq) === request) controller.pending.delete(seq);
  if (!sameScope(runtime, plan.scope) || plan.scope.actor.attributes.当前生命值 <= 0) retire(controller);
}

/** Only refreshed DOM for the same confirmed UID and its real resulting slot can receive a flight. */
export function presentNetworkEquipmentAnimation(runtime, plan) {
  if (!plan?.committed || plan.presented) return;
  plan.presented = true;
  const { controller, scope } = plan;
  if (
    plan.full ||
    controller.disposed ||
    plan.generation !== controller.generation ||
    !sameScope(runtime, scope)
  )
    return;
  const actor = scope.actor;
  for (const flight of [...controller.flights]) if (!flight.current()) stopFlight(flight);
  for (const transition of plan.transitions) {
    const current = () => {
      if (controller.disposed || controller.generation !== plan.generation || !sameScope(runtime, scope))
        return false;
      const item = findInventoryItem(actor, transition.id);
      return (
        actor.attributes.当前生命值 > 0 &&
        !runtime.state.ui?.死亡界面已显示 &&
        runtime.state.game?.游戏状态 !== '胜利' &&
        item &&
        Object.getPrototypeOf(item) === transition.prototype &&
        equipmentSlot(actor.equipment, transition.id) === transition.toSlot
      );
    };
    let flight;
    try {
      if (!current()) continue;
      const item = findInventoryItem(actor, transition.id);
      const targetEntry = sourceEntry(runtime, actor, item, transition.toSlot);
      if (!targetEntry) continue;
      const target =
        transition.toSlot === null ? targetEntry : slotElement(runtime, actor, transition.toSlot);
      for (const previous of [...controller.flights]) if (previous.id === transition.id) stopFlight(previous);
      flight = { id: transition.id, source: transition.source, current, stop: null };
      controller.flights.add(flight);
      flight.stop = playCapturedItemMovementAnimationWithRuntime(runtime, transition.source, () => target, {
        isCurrent: current,
        onStop: () => controller.flights.delete(flight),
      });
      if (!flight.stop?.active) controller.flights.delete(flight);
    } catch {
      if (flight) controller.flights.delete(flight);
      try {
        runtime.platform.globals?.gsap?.killTweensOf?.(transition.source.icon);
      } catch {}
      try {
        transition.source.icon.remove();
      } catch {}
    }
  }
}
