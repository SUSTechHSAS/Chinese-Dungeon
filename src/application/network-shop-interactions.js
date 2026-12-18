import { getLocalActor } from './actor-directory.js';
import { createNetworkShopDialog } from '../ui/trading/network-shop.js';
import { shopGoldBalance } from '../features/trading/host-settlement.js';
import { isItemInteractionView } from '../features/network/item-interaction-state.js';
import { acquireNetworkModalInput } from './network-modal-input.js';
import { hasNativePlayerAuthority } from './network-player-lifecycle.js';

const active = new WeakMap(),
  watched = new WeakSet(),
  openings = new WeakMap();
const counter = (value) => Number.isSafeInteger(value) && value >= 0;

function ready(runtime) {
  return (
    runtime.state.network?.联机模式 && runtime.session?.protocol?.enabled && runtime.session.ready !== false
  );
}

function hide(entry, mountToken = null) {
  const dialog = entry.dialog,
    input = entry.input;
  entry.dialog = null;
  entry.input = null;
  entry.binding = null;
  entry.mountToken = mountToken;
  try {
    const viewState = dialog?.captureViewState?.();
    if (viewState && entry.mountToken === mountToken && entry.dialog === null) entry.viewState = viewState;
    dialog?.remove();
  } finally {
    input?.release();
  }
}

/** null selects legacy routing; v2 only asks the host to interact with its authenticated current target. */
export function requestNetworkShop(runtime, actor = null) {
  if (!runtime.session?.protocol?.enabled || !runtime.state.network?.联机模式) return null;
  if ((actor != null && actor !== getLocalActor(runtime)) || runtime.session.ready === false) return false;
  return runtime.session.send('playerAction', { type: 'interact' }) !== false;
}

export function cancelNetworkShopDialog(runtime, opening = null) {
  openings.set(runtime, opening);
  const entry = active.get(runtime);
  if (!entry) return;
  active.delete(runtime);
  entry.pending = null;
  hide(entry);
}

export function refreshNetworkShopDialog(runtime) {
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

function npcAt(entry) {
  return entry.world.地牢[entry.receipt.y]?.[entry.receipt.x]?.关联物品;
}

/** Reads committed state only. Neither the receipt nor its renderer owns a native movement lock. */
function receiptCurrent(runtime, entry) {
  if (!sameSession(runtime, entry)) return false;
  const { actor, receipt, origin } = entry,
    npc = npcAt(entry),
    Type = receipt.kind === 'buy' ? runtime.types.神秘商人 : runtime.types.探险家;
  if (
    !npc ||
    Object.getPrototypeOf(npc) !== Type?.prototype ||
    String(npc.唯一标识) !== receipt.id ||
    !(npc.自定义数据 instanceof Map) ||
    actor.position.x !== origin.x ||
    actor.position.y !== origin.y ||
    Math.max(Math.abs(origin.x - receipt.x), Math.abs(origin.y - receipt.y)) > 1 ||
    !(actor.attributes.当前生命值 > 0) ||
    !(actor.attributes.允许移动 > 0)
  )
    return false;
  const remaining = npc.自定义数据.get(receipt.kind === 'buy' ? '刷新次数' : '交易次数');
  return counter(remaining) && remaining > 0;
}

// Optional labels from the committed NPC graph. Availability and prices come only from the quote.
function shopPresentation(entry) {
  const data = npcAt(entry).自定义数据;
  const stock = data.get('库存');
  const requirements = data.get('收购需求');
  const items =
    entry.receipt.kind === 'sell' ? entry.actor.inventory.values() : Array.isArray(stock) ? stock : [];
  const details = new Map();
  for (const item of items) {
    if (!item?.唯一标识) continue;
    details.set(String(item.唯一标识), {
      color: item.颜色表?.[item.颜色索引],
      description: typeof item.效果描述 === 'string' ? item.效果描述 : '',
    });
  }
  return {
    details,
    requirements: Array.isArray(requirements) ? requirements.filter((r) => typeof r?.名称 === 'string') : [],
  };
}

function deriveView(runtime, entry) {
  const { actor, receipt } = entry;
  const owned = new Set([...actor.inventory.values()].map((item) => String(item.唯一标识)));
  return {
    ...receipt,
    balance: shopGoldBalance(actor, runtime.types.金币),
    remaining: npcAt(entry).自定义数据.get(receipt.kind === 'buy' ? '刷新次数' : '交易次数'),
    offers: receipt.offers
      .filter((offer) => receipt.kind === 'buy' || owned.has(offer.itemId))
      .map((offer) => ({ ...offer })),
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
    ? action.action === 'shop' && action.data === payload.data
    : action.sessionId === payload.sessionId && action.offerId === payload.offerId;
}

function restoreRejected(runtime, entry, pending) {
  if (active.get(runtime) !== entry || entry.pending !== pending) return;
  pending.rejected = true;
  entry.pending = null;
  entry.submitted = false;
  if (!receiptCurrent(runtime, entry)) cancelNetworkShopDialog(runtime);
  else refresh(runtime, entry);
}

function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = [
    runtime.events?.on?.('protocol:reset', () => cancelNetworkShopDialog(runtime)),
    runtime.events?.on?.('protocol:snapshot', () => {
      const entry = active.get(runtime);
      if (!entry) return;
      entry.awaitingReceipt = true;
      hide(entry);
      if (!receiptCurrent(runtime, entry)) cancelNetworkShopDialog(runtime);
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
    cancelNetworkShopDialog(runtime);
    for (const stop of off) stop?.();
    watched.delete(runtime);
  });
}

function submitter(runtime, entry, data, binding) {
  return (offerId) => {
    if (entry.busy || entry.submitted || entry.pending || entry.binding !== binding) return false;
    if (offerId !== null && !data.offers.some((offer) => offer.offerId === offerId)) return false;
    if (!binding.current()) {
      refresh(runtime, entry);
      return false;
    }
    const payload = Object.freeze(
      offerId === null
        ? {
            type: 'confirmAction',
            action: 'shop',
            data: Object.freeze({ sessionId: data.sessionId, accept: false }),
          }
        : { type: data.kind, sessionId: data.sessionId, offerId },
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
    try {
      const sent = entry.session.send('playerAction', payload) !== false;
      pending.sending = false;
      // Rejection/republication can run inside send. Its recovered binding must survive this return.
      if (active.get(runtime) === entry && entry.pending === pending && !pending.rejected) {
        if (sent) {
          entry.submitted = true;
          hide(entry);
        } else {
          entry.pending = null;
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
    npc = npcAt(entry),
    npcData = npc.自定义数据,
    receipt = entry.receipt,
    input = entry.input,
    binding = { current: null, offers: JSON.stringify(data.offers), title: data.title };
  entry.binding = binding;
  binding.current = () =>
    entry.binding === binding &&
    entry.receipt === receipt &&
    entry.input === input &&
    (!input || input.current()) &&
    !entry.submitted &&
    ready(runtime) &&
    receiptCurrent(runtime, entry) &&
    entry.world.地牢 === dungeon &&
    keys.every((key, index) => entry.actor[key] === values[index]) &&
    npcAt(entry) === npc &&
    npc.自定义数据 === npcData;
  return binding;
}

function mount(runtime, entry) {
  const mountToken = {};
  hide(entry, mountToken);
  const ownsMount = () => active.get(runtime) === entry && entry.mountToken === mountToken;
  if (!ownsMount()) return false;
  if (!receiptCurrent(runtime, entry)) {
    if (ownsMount()) cancelNetworkShopDialog(runtime);
    return false;
  }
  if (!ready(runtime) || entry.submitted || entry.pending || entry.awaitingReceipt) return false;
  const data = deriveView(runtime, entry);
  if (!isItemInteractionView(data)) {
    if (ownsMount()) cancelNetworkShopDialog(runtime);
    return false;
  }
  const native = hasNativePlayerAuthority(runtime),
    input = acquireNetworkModalInput(runtime);
  if (!ownsMount() || (native && !input)) {
    input?.release();
    return false;
  }
  entry.input = input;
  const binding = bindDialogState(runtime, entry, data);
  let dialog;
  const discard = () => {
    try {
      dialog?.remove();
    } finally {
      input?.release();
      if (ownsMount() && entry.binding === binding) hide(entry);
    }
  };
  try {
    dialog = entry.render(runtime.platform.document, data, submitter(runtime, entry, data, binding), {
      ...shopPresentation(entry),
      canFocus: () => (input ? input.canFocus() : true),
    });
    if (!ownsMount() || !binding.current()) {
      discard();
      return false;
    }
    entry.dialog = dialog;
    dialog?.restoreViewState?.(entry.viewState);
    if (!ownsMount() || !binding.current()) {
      discard();
      return false;
    }
  } catch (error) {
    discard();
    throw error;
  }
  return true;
}

function refresh(runtime, entry) {
  if (!receiptCurrent(runtime, entry)) {
    if (active.get(runtime) === entry) cancelNetworkShopDialog(runtime);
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
    entry.binding.title !== data.title
  )
    return mount(runtime, entry);
  if (!entry.binding.current()) {
    if (!entry.dialog?.rebindSubmit || !isItemInteractionView(data)) return mount(runtime, entry);
    // Hydration replaces attribute/item/grid roots even when this quote's visible choices did
    // not change. Re-prove every current root and replace the submit binding, not the dialog.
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
  entry.dialog?.refresh(data.balance, data.remaining);
  return true;
}

/** Host re-publication permits retry; a normal committed state never revives a submitted request. */
export function openNetworkShopDialog(runtime, input, render = createNetworkShopDialog) {
  if (
    input?.type !== 'shop' ||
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
    cancelNetworkShopDialog(runtime);
    return true;
  }
  const opening = {};
  openings.set(runtime, opening);
  let entry;
  if (previous?.receipt.sessionId === input.sessionId) {
    if (
      !sameSession(runtime, previous) ||
      ['id', 'kind', 'floor', 'x', 'y'].some((key) => previous.receipt[key] !== input[key])
    )
      return false;
    entry = previous;
    entry.receipt = structuredClone(input);
    entry.pending = null;
    entry.submitted = false;
    entry.awaitingReceipt = false;
    if (render !== createNetworkShopDialog) entry.render = render;
  } else {
    cancelNetworkShopDialog(runtime, opening);
    if (openings.get(runtime) !== opening) return false;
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
      input: null,
      mountToken: null,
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
