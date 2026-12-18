import { getLocalActor } from './actor-directory.js';
import { isItemInteractionView } from '../features/network/item-interaction-state.js';
import { getItemOwner } from '../features/items/ownership.js';
import { shopGoldBalance } from '../features/trading/host-settlement.js';
import { createNetworkRepairDialog } from '../ui/crafting/network-repair.js';

const active = new WeakMap(),
  watched = new WeakSet();
const positive = (value) => Number.isSafeInteger(value) && value > 0;

function ready(runtime) {
  return (
    runtime.state.network?.联机模式 && runtime.session?.protocol?.enabled && runtime.session.ready !== false
  );
}

function byId(actor, id) {
  for (const item of actor.inventory.values()) if (String(item.唯一标识) === id) return item;
  return null;
}

/** V1 keeps its adapter; a disconnected/reset v2 client never falls back to local repairs. */
export function requestNetworkRepair(runtime, actor, station) {
  if (!runtime.state.network?.联机模式) return null;
  if (runtime.session?.ready === false) return false;
  if (!runtime.session?.protocol?.enabled) return null;
  if (actor !== getLocalActor(runtime) || !station || station.唯一标识 == null) return false;
  const carried = actor.inventory.get(station.唯一标识) === station;
  if (!carried && runtime.state.world.地牢[station.y]?.[station.x]?.关联物品 !== station) return false;
  return (
    runtime.session.send(
      'playerAction',
      carried ? { type: 'useItem', id: String(station.唯一标识) } : { type: 'interact' },
    ) !== false
  );
}

function hide(entry) {
  const dialog = entry.dialog;
  if (dialog?.captureViewState) entry.viewState = dialog.captureViewState();
  entry.dialog = null;
  entry.binding = null;
  dialog?.remove();
}

export function cancelNetworkRepairDialog(runtime) {
  const entry = active.get(runtime);
  if (!entry) return;
  active.delete(runtime);
  entry.pending = null;
  hide(entry);
}

export function refreshNetworkRepairDialog(runtime) {
  const entry = active.get(runtime);
  return entry ? refresh(runtime, entry) : false;
}

function sameSession(runtime, entry) {
  return (
    active.get(runtime) === entry &&
    getLocalActor(runtime) === entry.actor &&
    runtime.session === entry.session &&
    entry.session.protocol === entry.protocol &&
    entry.protocol.enabled &&
    runtime.state.network?.联机模式 &&
    runtime.state.world === entry.world &&
    entry.world.当前层数 === entry.receipt.floor
  );
}

function stationAt(entry) {
  const { actor, receipt, world } = entry;
  return receipt.location === 'inventory'
    ? byId(actor, receipt.id)
    : world.地牢[receipt.y]?.[receipt.x]?.关联物品;
}

/** The committed private graph owns the equipment and lock. This only reads their current proof. */
function receiptCurrent(runtime, entry) {
  if (!sameSession(runtime, entry)) return false;
  const { actor, receipt, origin } = entry,
    station = stationAt(entry),
    prototype = runtime.types.重铸台?.prototype;
  if (
    !station ||
    !prototype ||
    Object.getPrototypeOf(station) !== prototype ||
    station.计算修复消耗 !== prototype.计算修复消耗 ||
    String(station.唯一标识) !== receipt.id ||
    !(station.自定义数据 instanceof Map) ||
    !(actor.attributes.当前生命值 > 0) ||
    !(actor.attributes.允许移动 > 0) ||
    actor.position.x !== origin.x ||
    actor.position.y !== origin.y ||
    (receipt.location === 'inventory'
      ? station.是否隐藏
      : Math.max(Math.abs(origin.x - receipt.x), Math.abs(origin.y - receipt.y)) > 1)
  )
    return false;
  const owner = getItemOwner(station),
    remaining = station.自定义数据.get('耐久'),
    maximum = station.自定义数据.get('最大耐久');
  return (
    (owner == null || owner === actor) && positive(remaining) && positive(maximum) && remaining <= maximum
  );
}

function available(entry) {
  const items = new Map(),
    result = new Set();
  for (const item of entry.actor.inventory.values()) items.set(String(item.唯一标识), item);
  for (const offer of entry.receipt.offers) {
    const item = items.get(offer.itemId);
    if (
      item &&
      (getItemOwner(item) == null || getItemOwner(item) === entry.actor) &&
      Number(item.自定义数据.get('耐久')) === offer.durability &&
      Number(item.自定义数据.get('原耐久')) === offer.maximum &&
      !item.自定义数据.get('不可破坏')
    )
      result.add(offer.offerId);
  }
  return result;
}

function deriveView(runtime, entry) {
  const valid = available(entry),
    station = stationAt(entry);
  return {
    ...entry.receipt,
    balance: shopGoldBalance(entry.actor, runtime.types.金币),
    remaining: station.自定义数据.get('耐久'),
    maximumUses: station.自定义数据.get('最大耐久'),
    offers: entry.receipt.offers.filter((offer) => valid.has(offer.offerId)).map((offer) => ({ ...offer })),
  };
}

function matchesAction(pending, action) {
  const payload = pending.payload;
  if (!action || action.type !== payload.type) return false;
  if (
    Object.keys(action).some((key) => !['protocol', 'seq', 'ackRev', ...Object.keys(payload)].includes(key))
  )
    return false;
  return payload.type === 'confirmAction'
    ? action.action === 'repair' && action.data === payload.data
    : action.sessionId === payload.sessionId && action.offerId === payload.offerId;
}

function restoreRejected(runtime, entry, pending) {
  if (active.get(runtime) !== entry || entry.pending !== pending) return;
  pending.rejected = true;
  entry.pending = null;
  entry.submitted = false;
  entry.dialog?.pending?.(false);
  if (!receiptCurrent(runtime, entry)) cancelNetworkRepairDialog(runtime);
  else refresh(runtime, entry);
}

function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = [
    runtime.events?.on?.('protocol:reset', () => cancelNetworkRepairDialog(runtime)),
    runtime.events?.on?.('protocol:snapshot', () => {
      const entry = active.get(runtime);
      if (!entry) return;
      entry.awaitingReceipt = true;
      hide(entry);
      if (!receiptCurrent(runtime, entry)) cancelNetworkRepairDialog(runtime);
    }),
    runtime.events?.on?.('protocol:state', () => {
      const entry = active.get(runtime);
      if (entry) refresh(runtime, entry);
    }),
    runtime.events?.on?.('network:outgoing', ({ event, args } = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending,
        action = args?.[0];
      if (
        !pending?.sending ||
        pending.seq !== null ||
        pending.session !== runtime.session ||
        pending.protocol !== runtime.session.protocol ||
        event !== 'playerAction' ||
        !Number.isSafeInteger(action?.seq) ||
        action.seq <= 0 ||
        action.seq !== pending.expectedSeq ||
        !matchesAction(pending, action)
      )
        return;
      pending.seq = action.seq;
      pending.action = action;
    }),
    runtime.events?.on?.('protocol:rejected', ({ seq, action } = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending;
      if (
        !pending ||
        pending.session !== runtime.session ||
        pending.protocol !== runtime.session.protocol ||
        !Number.isSafeInteger(seq) ||
        seq <= 0 ||
        seq !== pending.seq ||
        action !== pending.action ||
        !matchesAction(pending, action) ||
        (pending.payload.data?.sessionId ?? pending.payload.sessionId) !== entry.receipt.sessionId
      )
        return;
      restoreRejected(runtime, entry, pending);
    }),
  ];
  runtime.onDispose?.(() => {
    cancelNetworkRepairDialog(runtime);
    for (const stop of off) stop?.();
    watched.delete(runtime);
  });
}

function submitter(runtime, entry, data, binding) {
  return (offerId) => {
    if (entry.busy || entry.submitted || entry.pending || entry.binding !== binding) return false;
    if (
      offerId !== null &&
      (!data.offers.some((offer) => offer.offerId === offerId) || !available(entry).has(offerId))
    )
      return false;
    if (!binding.current()) {
      refresh(runtime, entry);
      return false;
    }
    const payload = Object.freeze(
      offerId === null
        ? {
            type: 'confirmAction',
            action: 'repair',
            data: Object.freeze({ sessionId: data.sessionId, accept: false }),
          }
        : { type: 'repairItemAction', sessionId: data.sessionId, offerId },
    );
    const pending = {
      payload,
      seq: null,
      expectedSeq: entry.protocol.lastSeq + 1,
      action: null,
      session: entry.session,
      protocol: entry.protocol,
      sending: true,
      rejected: false,
    };
    if (!Number.isSafeInteger(pending.expectedSeq) || pending.expectedSeq <= 0) return false;
    entry.busy = true;
    entry.pending = pending;
    entry.dialog?.pending?.(true);
    try {
      const sent = entry.session.send('playerAction', payload) !== false;
      pending.sending = false;
      // A synchronous rejection or current-session receipt may already have restored the UI.
      if (active.get(runtime) === entry && entry.pending === pending && !pending.rejected) {
        if (sent) {
          entry.submitted = true;
          hide(entry);
        } else {
          entry.pending = null;
          entry.dialog?.pending?.(false);
          refresh(runtime, entry);
        }
      }
      return sent;
    } catch (error) {
      pending.sending = false;
      if (active.get(runtime) === entry && entry.pending === pending && !pending.rejected) {
        entry.submitted = true;
        hide(entry);
      }
      throw error;
    } finally {
      entry.busy = false;
    }
  };
}

function bindDialogState(runtime, entry, data) {
  const keys = ['inventory', 'equipment', 'attributes', 'position'],
    values = keys.map((key) => entry.actor[key]),
    dungeon = entry.world.地牢,
    station = stationAt(entry),
    stationData = station.自定义数据,
    receipt = entry.receipt,
    binding = {
      current: null,
      offers: JSON.stringify(data.offers),
      maximumUses: data.maximumUses,
      title: data.title,
    };
  entry.binding = binding;
  binding.current = () =>
    entry.binding === binding &&
    entry.receipt === receipt &&
    !entry.submitted &&
    ready(runtime) &&
    receiptCurrent(runtime, entry) &&
    entry.world.地牢 === dungeon &&
    keys.every((key, index) => entry.actor[key] === values[index]) &&
    stationAt(entry) === station &&
    station.自定义数据 === stationData;
  return binding;
}

function mount(runtime, entry) {
  hide(entry);
  if (!receiptCurrent(runtime, entry)) {
    if (active.get(runtime) === entry) cancelNetworkRepairDialog(runtime);
    return false;
  }
  if (!ready(runtime) || entry.submitted || entry.pending || entry.awaitingReceipt) return false;
  const data = deriveView(runtime, entry);
  if (!isItemInteractionView(data)) {
    cancelNetworkRepairDialog(runtime);
    return false;
  }
  const binding = bindDialogState(runtime, entry, data);
  let dialog;
  try {
    dialog = entry.render(runtime.platform.document, data, submitter(runtime, entry, data, binding));
    if (!binding.current()) {
      dialog?.remove();
      if (active.get(runtime) === entry && entry.binding === binding) hide(entry);
      return false;
    }
    entry.dialog = dialog;
    dialog?.restoreViewState?.(entry.viewState);
    if (!binding.current()) {
      dialog?.remove();
      if (active.get(runtime) === entry && entry.binding === binding) hide(entry);
      return false;
    }
  } catch (error) {
    dialog?.remove();
    if (active.get(runtime) === entry && entry.binding === binding) hide(entry);
    throw error;
  }
  return true;
}

function refresh(runtime, entry) {
  if (!receiptCurrent(runtime, entry)) {
    if (active.get(runtime) === entry) cancelNetworkRepairDialog(runtime);
    return false;
  }
  if (entry.submitted || entry.pending || entry.awaitingReceipt || !ready(runtime)) {
    hide(entry);
    return false;
  }
  const data = deriveView(runtime, entry);
  if (
    !entry.binding ||
    entry.binding.offers !== JSON.stringify(data.offers) ||
    entry.binding.maximumUses !== data.maximumUses ||
    entry.binding.title !== data.title
  )
    return mount(runtime, entry);
  if (!entry.binding.current()) {
    if (!entry.dialog?.rebindSubmit || !isItemInteractionView(data)) return mount(runtime, entry);
    // Preserve focus/scroll during ordinary native graph hydration, while a fresh captured
    // binding still rejects stale source, ownership, position, money and equipment roots.
    const binding = bindDialogState(runtime, entry, data);
    if (!binding.current()) {
      if (active.get(runtime) === entry && entry.binding === binding) hide(entry);
      return false;
    }
    entry.dialog.rebindSubmit(submitter(runtime, entry, data, binding));
    if (!binding.current()) {
      if (active.get(runtime) === entry && entry.binding === binding) hide(entry);
      return false;
    }
  }
  entry.dialog?.refresh(data.balance, data.remaining, new Set(data.offers.map((offer) => offer.offerId)));
  return true;
}

/** Reasserted host quotes can change candidates; ordinary state cannot reopen submitted actions. */
export function openNetworkRepairDialog(runtime, input, render = createNetworkRepairDialog) {
  if (
    input?.type !== 'reforge' ||
    !isItemInteractionView(input) ||
    !runtime.state.network?.联机模式 ||
    !runtime.session?.protocol?.enabled
  )
    return false;
  const previous = active.get(runtime);
  if (input.closed === true) {
    if (
      previous?.receipt.sessionId !== input.sessionId ||
      (input.id !== undefined && previous.receipt.id !== input.id) ||
      previous.session !== runtime.session ||
      previous.protocol !== runtime.session.protocol
    )
      return false;
    cancelNetworkRepairDialog(runtime);
    return true;
  }
  let entry;
  if (previous?.receipt.sessionId === input.sessionId) {
    if (
      !sameSession(runtime, previous) ||
      ['id', 'floor', 'location', 'x', 'y'].some((key) => previous.receipt[key] !== input[key])
    )
      return false;
    entry = previous;
    entry.receipt = structuredClone(input);
    entry.pending = null;
    entry.submitted = false;
    entry.awaitingReceipt = false;
    if (render !== createNetworkRepairDialog) entry.render = render;
  } else {
    cancelNetworkRepairDialog(runtime);
    const actor = getLocalActor(runtime);
    entry = {
      receipt: structuredClone(input),
      actor,
      session: runtime.session,
      protocol: runtime.session.protocol,
      world: runtime.state.world,
      origin: { ...actor.position },
      render,
      dialog: null,
      viewState: null,
      binding: null,
      busy: false,
      pending: null,
      submitted: false,
      awaitingReceipt: false,
    };
    active.set(runtime, entry);
  }
  watch(runtime);
  return mount(runtime, entry);
}
