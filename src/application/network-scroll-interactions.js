import { enchantmentCatalog } from '../features/enchantments/catalog.js';
import { getLocalActor } from './actor-directory.js';
import { createNetworkScrollDialog } from '../ui/items/network-scroll-dialog.js';
import { getItemOwner } from '../features/items/ownership.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { isItemInteractionView } from '../features/network/item-interaction-state.js';

const active = new WeakMap(),
  watched = new WeakSet();
function ready(runtime) {
  return (
    runtime.state.network.联机模式 && runtime.session?.protocol?.enabled && runtime.session.ready !== false
  );
}

function findScroll(actor, id) {
  return [...actor.inventory.values()].find((item) => item.唯一标识?.toString() === id);
}

/** Read committed private state only; a missing receipt/owned lock never authorizes native cleanup. */
function receiptCurrent(runtime, entry) {
  if (
    !runtime.state.network.联机模式 ||
    runtime.session !== entry.session ||
    runtime.session?.protocol !== entry.protocol ||
    !entry.protocol.enabled
  )
    return false;
  const actor = getLocalActor(runtime),
    item = findScroll(actor, entry.receipt.id);
  if (!item || actor.attributes.允许移动 !== 1 || !(actor.attributes.当前生命值 > 0)) return false;
  const owner = getItemOwner(item);
  return (
    (owner == null || owner === actor) &&
    actor.inventory.get(item.唯一标识) === item &&
    actor.equipment.get(item.装备槽位) === item &&
    getActiveEquipment(actor).includes(item)
  );
}

function hide(entry) {
  const dialog = entry.dialog;
  entry.dialog = null;
  entry.binding = null;
  try {
    if (typeof dialog?.getViewState === 'function') entry.viewState = dialog.getViewState();
  } finally {
    dialog?.remove();
  }
}

export function cancelNetworkScrollDialog(runtime) {
  const entry = active.get(runtime);
  if (!entry) return;
  active.delete(runtime);
  entry.pending = null;
  hide(entry);
}

function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = [
    runtime.events?.on?.('protocol:reset', () => cancelNetworkScrollDialog(runtime)),
    runtime.events?.on?.('protocol:snapshot', () => {
      const entry = active.get(runtime);
      // A snapshot is a submission barrier. Keep the host receipt while its committed graph
      // and same-revision openUI arrive; callbacks tied to the old graph are already obsolete.
      if (entry) hide(entry);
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
        pending.protocol !== runtime.session?.protocol ||
        event !== 'playerAction' ||
        action?.type !== 'confirmAction' ||
        action.action !== 'scroll' ||
        action.data !== pending.data ||
        action.seq !== pending.expectedSeq ||
        !Number.isSafeInteger(action.seq) ||
        action.seq <= 0
      )
        return;
      pending.seq = action.seq;
      pending.action = action;
    }),
    runtime.events?.on?.('protocol:rejected', ({ seq, action, message } = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending;
      if (
        !pending ||
        pending.session !== runtime.session ||
        pending.protocol !== runtime.session?.protocol ||
        !Number.isSafeInteger(seq) ||
        seq <= 0 ||
        seq !== pending.seq ||
        action !== pending.action ||
        action?.data !== pending.data ||
        action.type !== 'confirmAction' ||
        action.action !== 'scroll' ||
        pending.data.sessionId !== entry.receipt.sessionId
      )
        return;
      restoreRejected(runtime, entry, pending);
      if (typeof message === 'string')
        runtime.rules.notifications?.显示通知?.call(undefined, message, '警告');
    }),
  ];
  runtime.onDispose?.(() => {
    cancelNetworkScrollDialog(runtime);
    for (const fn of off) fn?.();
    watched.delete(runtime);
  });
}

function lifetime(runtime, actor, item, entry, binding) {
  const session = runtime.session,
    protocol = session.protocol;
  const inventory = actor.inventory,
    attributes = actor.attributes,
    equipment = actor.equipment,
    position = actor.position,
    activeScrolls = actor.activeScrolls,
    page = actor.equipmentPage,
    pageSize = actor.equipmentPageSize;
  const world = runtime.state.world,
    dungeon = world.地牢,
    floor = world.当前层数;
  const id = item.唯一标识,
    itemData = item.自定义数据,
    owner = getItemOwner(item),
    slot = item.装备槽位;
  return () =>
    active.get(runtime) === entry &&
    entry.binding === binding &&
    !entry.submitted &&
    actor === getLocalActor(runtime) &&
    runtime.state.network.联机模式 &&
    runtime.session === session &&
    session === entry.session &&
    session.protocol === protocol &&
    protocol === entry.protocol &&
    protocol.enabled &&
    session.ready !== false &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    actor.inventory === inventory &&
    inventory.get(id) === item &&
    item.唯一标识 === id &&
    item.自定义数据 === itemData &&
    getItemOwner(item) === owner &&
    (owner == null || owner === actor) &&
    item.装备槽位 === slot &&
    actor.attributes === attributes &&
    attributes.当前生命值 > 0 &&
    attributes.允许移动 === 1 &&
    actor.equipment === equipment &&
    equipment.get(slot) === item &&
    actor.position === position &&
    actor.activeScrolls === activeScrolls &&
    actor.equipmentPage === page &&
    actor.equipmentPageSize === pageSize &&
    getActiveEquipment(actor).includes(item);
}

function selection(data, value) {
  if (!value || typeof value !== 'object') return null;
  if (value.cancel === true) return { sessionId: data.sessionId, cancel: true };
  const choice = data.choices.find((entry) => entry.index === value.choice);
  const target = data.equipment.find((entry) => entry.id === value.equipmentId);
  if (!choice || !target || (data.selectedChoice != null && data.selectedChoice !== value.choice))
    return null;
  const allowed = enchantmentCatalog.get(choice.name)?.allowedTypes;
  if (target.type && allowed && !allowed.includes(target.type)) return null;
  return { sessionId: data.sessionId, choice: value.choice, equipmentId: value.equipmentId };
}

function submitter(runtime, entry, data, current, binding) {
  const session = entry.session;
  return (value) => {
    if (
      active.get(runtime) !== entry ||
      entry.busy ||
      entry.submitted ||
      entry.pending ||
      entry.binding !== binding
    )
      return false;
    entry.busy = true;
    let pending = null;
    try {
      if (!current()) {
        refresh(runtime, entry);
        return false;
      }
      const payload = selection(data, value);
      if (!payload) return false;
      const send = session.send;
      if (!current() || typeof send !== 'function') {
        refresh(runtime, entry);
        return false;
      }
      const body = Object.freeze(payload);
      pending = {
        data: body,
        seq: null,
        expectedSeq: session.protocol.lastSeq + 1,
        action: null,
        session,
        protocol: session.protocol,
        sending: true,
        rejected: false,
        resyncRequested: false,
      };
      entry.pending = pending;
      const sent =
        Reflect.apply(send, session, [
          'playerAction',
          { type: 'confirmAction', action: 'scroll', data: body },
        ]) !== false;
      pending.sending = false;
      // Rejection or explicit host re-publication can happen inside send. Its old return must
      // not submit/hide a recovered dialog, or overwrite a newer host view's pending operation.
      if (active.get(runtime) === entry && entry.pending === pending && !pending.rejected) {
        if (sent) {
          entry.submitted = true;
          hide(entry);
        } else {
          entry.pending = null;
          if (!current()) refresh(runtime, entry);
        }
      }
      return sent;
    } catch (error) {
      if (pending) {
        pending.sending = false;
        if (active.get(runtime) === entry && entry.pending === pending && !pending.rejected) {
          entry.submitted = true;
          hide(entry);
        }
      } else if (active.get(runtime) === entry && entry.binding === binding) hide(entry);
      throw error;
    } finally {
      entry.busy = false;
    }
  };
}

function restoreRejected(runtime, entry, pending) {
  if (active.get(runtime) !== entry || entry.pending !== pending) return;
  pending.rejected = true;
  entry.pending = null;
  entry.submitted = false;
  if (!receiptCurrent(runtime, entry)) {
    cancelNetworkScrollDialog(runtime);
    return;
  }
  if (ready(runtime)) mount(runtime, entry);
  else {
    hide(entry);
    if (!pending.resyncRequested) {
      pending.resyncRequested = true;
      pending.session.requestResync?.({ full: true, reason: 'SCROLL_ACTION_REJECTED' });
    }
  }
}

function mount(runtime, entry) {
  hide(entry);
  if (!ready(runtime) || entry.submitted || active.get(runtime) !== entry) return false;
  if (!receiptCurrent(runtime, entry)) {
    cancelNetworkScrollDialog(runtime);
    return false;
  }
  const actor = getLocalActor(runtime),
    item = findScroll(actor, entry.receipt.id),
    data = entry.receipt,
    binding = { current: null };
  entry.binding = binding;
  binding.current = lifetime(runtime, actor, item, entry, binding);
  if (!binding.current()) {
    hide(entry);
    return false;
  }
  let dialog;
  try {
    dialog = entry.render(
      runtime.platform.document,
      data,
      submitter(runtime, entry, data, binding.current, binding),
      {
        viewState: entry.viewState,
        allowedTypes: new Map(
          data.choices.map(({ name }) => [name, enchantmentCatalog.get(name)?.allowedTypes]),
        ),
        equipmentInfo: new Map(
          getActiveEquipment(actor)
            .filter(Boolean)
            .map((target) => [
              String(target.唯一标识),
              {
                icon: target.图标,
                color: target.颜色表?.[target.颜色索引],
                durability: target.自定义数据?.get?.('耐久'),
              },
            ]),
        ),
      },
    );
    if (!binding.current()) {
      dialog?.remove();
      if (active.get(runtime) === entry && entry.binding === binding) hide(entry);
      return false;
    }
    entry.dialog = dialog;
  } catch (error) {
    dialog?.remove();
    if (active.get(runtime) === entry && entry.binding === binding) hide(entry);
    throw error;
  }
  return true;
}

function refresh(runtime, entry) {
  if (active.get(runtime) !== entry) return;
  if (!receiptCurrent(runtime, entry)) {
    cancelNetworkScrollDialog(runtime);
    return;
  }
  // Ordinary state may replace the private graph but never acknowledges/reopens a submitted UI.
  if (entry.submitted || !ready(runtime)) hide(entry);
  else if (!entry.binding?.current()) mount(runtime, entry);
}

function receipt(data) {
  return Object.freeze({
    ...data,
    choices: Object.freeze(data.choices.map((choice) => Object.freeze({ ...choice }))),
    equipment: Object.freeze(data.equipment.map((item) => Object.freeze({ ...item }))),
  });
}

/** Request-only host receipt. Local presentation never pays, enchants, unlocks or replays an intent. */
export function openNetworkScrollDialog(runtime, data, render = createNetworkScrollDialog) {
  if (!isItemInteractionView(data) || data.type !== 'scroll') return false;
  if (!runtime.state.network.联机模式 || !runtime.session?.protocol?.enabled) return false;
  const previous = active.get(runtime);
  if (data.closed === true) {
    if (previous?.receipt.sessionId === data.sessionId && previous.receipt.id === data.id)
      cancelNetworkScrollDialog(runtime);
    return true;
  }
  let entry;
  if (
    previous?.receipt.sessionId === data.sessionId &&
    previous.session === runtime.session &&
    previous.protocol === runtime.session.protocol
  ) {
    if (previous.receipt.id !== data.id || previous.receipt.kind !== data.kind) return false;
    entry = previous;
    entry.receipt = receipt(data);
    entry.pending = null;
    entry.submitted = false; // Only explicit host re-publication, not a state patch, permits retry.
    if (render !== createNetworkScrollDialog) entry.render = render;
  } else {
    cancelNetworkScrollDialog(runtime);
    entry = {
      dialog: null,
      binding: null,
      busy: false,
      submitted: false,
      pending: null,
      render,
      receipt: receipt(data),
      session: runtime.session,
      protocol: runtime.session.protocol,
    };
    active.set(runtime, entry);
  }
  watch(runtime);
  return mount(runtime, entry);
}
