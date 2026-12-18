import { getLocalActor } from './actor-directory.js';
import { hasActorCraftingImplementation, runLocalCraftingOperation } from './player-crafting.js';

const entries = new WeakMap(),
  watched = new WeakSet(),
  windowRenders = new WeakMap(),
  previewRenders = new WeakMap();
const pendingViews = new WeakMap();
const queuedActions = new WeakMap();
const queuedViews = new WeakMap();
const MAX_QUEUED_ACTIONS = 64;

// A result belongs to the displayed recipe, not the next revision of the workbench.
function syncFusionOutput(runtime) {
  const entry = entries.get(runtime);
  const busy = Boolean(entry?.pending || entry?.adds.length || queuedActions.get(runtime)?.length);
  if (entry && entry.outputBusy === busy) return;
  const output = runtime.platform?.document?.getElementById?.('融合输出格子');
  if (!output?.dataset) return;
  if (entry) entry.outputBusy = busy;
  if (busy) {
    output.dataset.fusionSync = 'true';
    output.setAttribute('aria-disabled', 'true');
  } else {
    delete output.dataset.fusionSync;
    output.removeAttribute('aria-disabled');
  }
}

function showPendingMaterials(runtime, adds) {
  const old = pendingViews.get(runtime);
  if (old) {
    for (const slot of old) delete slot.dataset.fusionPending;
    pendingViews.delete(runtime);
  }
  if (!adds?.length) return;
  const slots = new Set();
  for (const { slot, icon } of adds) {
    const element = runtime.platform?.document?.getElementById?.('融合区格子' + (slot + 1));
    if (!element?.dataset) continue;
    element.dataset.fusionPending = icon;
    slots.add(element);
  }
  pendingViews.set(runtime, slots);
}

function showQueuedFusionActions(runtime, queue) {
  for (const element of queuedViews.get(runtime) ?? []) {
    delete element.dataset.fusionQueued;
    if (element.title === '操作等待同步') element.title = '';
  }
  queuedViews.delete(runtime);
  if (!queue?.length) return;
  const marked = new Set();
  for (const intent of queue) {
    const indexes = intent.kind === 'remove'
      ? intent.data.all === true ? [0, 1, 2, 3] : [intent.data.index]
      : [];
    for (const index of indexes) {
      const element = runtime.platform?.document?.getElementById?.('融合区格子' + (index + 1));
      if (!element?.dataset) continue;
      element.dataset.fusionQueued = 'remove';
      element.title = '操作等待同步';
      marked.add(element);
    }
  }
  if (marked.size) queuedViews.set(runtime, marked);
}

function clearQueuedFusionActions(runtime) {
  queuedActions.delete(runtime);
  showQueuedFusionActions(runtime, null);
}

function previewSlot(runtime, entry, item) {
  const slots = entry.binding.slots.slice();
  const Gold = runtime.types?.金币;
  const gold = typeof Gold === 'function' && item instanceof Gold;
  const amounts = gold ? [...runtime.state.game.fusionGoldQuantities] : null;
  const id = String(item.唯一标识);
  let available = item.堆叠数量;
  for (const add of entry.adds) {
    if (add.command.id === id) available--;
    slots[add.slot] = add.item;
    if (gold) amounts[add.slot] = (amounts[add.slot] ?? 0) + 1;
  }
  if (available <= 0) return -1;
  return slots.findIndex((value, index) =>
    value === null || (gold && value instanceof Gold && amounts[index] < runtime.data.最大堆叠数));
}
const online = (runtime) => runtime.state.network?.联机模式 && runtime.session?.protocol?.enabled;
const samePreview = (left, right) =>
  left === right ||
  (left && right && ['id', 'recipe', 'note'].every((key) => Object.is(left[key], right[key])));
const commandMatches = (command, packet) =>
  packet &&
  ['type', 'sessionId', 'revision', 'id', 'index', 'all'].every((key) =>
    Object.is(command[key], packet[key]),
  );

export function resetNetworkFusion(runtime) {
  showPendingMaterials(runtime, null);
  clearQueuedFusionActions(runtime);
  entries.delete(runtime);
  syncFusionOutput(runtime);
  windowRenders.delete(runtime);
  previewRenders.delete(runtime);
}

/** Called only after the private graph has validated and committed, never on raw socket input. */
export function commitNetworkFusion(runtime, fusion, ackSeq, { full = false } = {}) {
  if (!fusion.sessionId) {
    resetNetworkFusion(runtime);
    return;
  }
  const actor = getLocalActor(runtime),
    session = runtime.session;
  let entry = entries.get(runtime);
  const previousAdds = entry?.adds.length ?? 0;
  const sameBench = entry && entry.actor === actor && entry.session === session &&
    entry.protocol === session.protocol && entry.sessionId === fusion.sessionId;
  if (!sameBench || full) clearQueuedFusionActions(runtime);
  if (!sameBench || full || entry.revision !== fusion.revision) {
    const adds = sameBench && !full ? entry.adds : [];
    entry = {
      actor,
      session,
      protocol: session.protocol,
      sessionId: fusion.sessionId,
      revision: fusion.revision,
      pending: null,
      adds,
      binding: null,
    };
  }
  const adds = entry.adds;
  while (adds.length && (adds[0].seq <= ackSeq || adds[0].command.revision < fusion.revision)) adds.shift();
  if (adds.length && adds[0].command.revision !== fusion.revision) adds.length = 0;
  if (previousAdds !== adds.length) entry.needsMaterialPaint = true;
  const slots = runtime.state.game.融合区物品,
    result = runtime.state.game.融合结果,
    preview = fusion.preview ?? null,
    previous = entry.binding;
  if (
    full ||
    !previous ||
    previous.inventory !== actor.inventory ||
    previous.slots !== slots ||
    previous.result !== result ||
    !samePreview(previous.preview, preview)
  ) {
    // A displayed graph is an immutable ticket, even when its native session/revision is retained.
    entry.binding = Object.freeze({
      inventory: actor.inventory,
      slots,
      result,
      preview: preview ? Object.freeze({ ...preview }) : null,
    });
    entry.needsView = true;
  }
  // Attributes-only updates do not redraw the window. Keep its display ticket, but read live HP.
  entry.attributes = actor.attributes;
  entry.commitToken = {};
  if (full) entry.pending = null;
  if (entry.pending?.seq != null && ackSeq >= entry.pending.seq) entry.pending = null;
  entries.set(runtime, entry);
  if (!watched.has(runtime)) {
    watched.add(runtime);
    const off = [
      runtime.events.on('protocol:reset', () => resetNetworkFusion(runtime)),
      runtime.events.on('session:disconnected', () => resetNetworkFusion(runtime)),
      runtime.events.on('protocol:snapshot', ({ event } = {}) => {
        // stateSnapshot is committed/presented before this event; do not retire its new ticket.
        if (event !== 'stateSnapshot') resetNetworkFusion(runtime);
      }),
      runtime.events.on('protocol:state', () => {
        const entry = entries.get(runtime);
        if (entry?.needsMaterialPaint) {
          entry.needsMaterialPaint = false;
          showPendingMaterials(runtime, entry.adds);
        }
        flushQueuedFusionActions(runtime);
        syncFusionOutput(runtime);
        refreshNetworkFusionView(runtime);
      }),
      runtime.events.on('protocol:synchronized', () => {
        flushQueuedFusionActions(runtime);
        syncFusionOutput(runtime);
        refreshNetworkFusionView(runtime);
      }),
      runtime.events.on('network:outgoing', ({ event, args } = {}) => {
        const entry = entries.get(runtime),
          pending = entry?.pending,
          packet = args?.[0];
        if (
          !pending?.sending ||
          pending.seq !== null ||
          event !== 'playerAction' ||
          pending.session !== runtime.session ||
          pending.protocol !== runtime.session?.protocol ||
          !Number.isSafeInteger(packet?.seq) ||
          packet.seq <= 0 ||
          packet.seq !== pending.expectedSeq ||
          !commandMatches(pending.command, packet)
        )
          return;
        pending.seq = packet.seq;
        pending.action = packet;
      }),
      runtime.events.on('protocol:rejected', ({ seq, action } = {}) => {
        const entry = entries.get(runtime),
          pending = entry?.pending;
        if (entry?.adds.length && action?.type === 'fuseAdd') {
          const index = entry.adds.findIndex((add) => add.seq === seq && add.action === action);
          if (index >= 0) {
            // Later additions depend on this revision. Never retry or stage them locally.
            entry.adds.length = index;
            showPendingMaterials(runtime, entry.adds);
            flushQueuedFusionActions(runtime);
            syncFusionOutput(runtime);
            return;
          }
        }
        if (
          !pending ||
          pending.session !== runtime.session ||
          pending.protocol !== runtime.session?.protocol ||
          pending.command.sessionId !== entry.sessionId ||
          pending.command.revision !== entry.revision ||
          !Number.isSafeInteger(seq) ||
          seq <= 0 ||
          seq !== pending.seq ||
          action !== pending.action ||
          !commandMatches(pending.command, action)
        )
          return;
        pending.rejected = true;
        entry.pending = null;
        flushQueuedFusionActions(runtime);
        syncFusionOutput(runtime);
      }),
    ];
    runtime.onDispose?.(() => {
      resetNetworkFusion(runtime);
      for (const stop of off) stop?.();
      watched.delete(runtime);
    });
  }
}

function bound(runtime, entry, binding) {
  return (
    entry &&
    binding &&
    entries.get(runtime) === entry &&
    entry.binding === binding &&
    getLocalActor(runtime) === entry.actor &&
    runtime.session === entry.session &&
    entry.session.protocol === entry.protocol &&
    online(runtime) &&
    entry.actor.inventory === binding.inventory &&
    entry.actor.attributes === entry.attributes &&
    runtime.state.game.融合区物品 === binding.slots &&
    runtime.state.game.融合结果 === binding.result
  );
}

function current(runtime, entry, binding = entry?.binding) {
  return (
    bound(runtime, entry, binding) && entry.session.ready !== false && entry.actor.attributes.当前生命值 > 0
  );
}

function refreshNetworkFusionView(runtime) {
  const entry = entries.get(runtime),
    binding = entry?.binding;
  if (
    !entry?.needsView ||
    entry.refreshing ||
    !current(runtime, entry, binding) ||
    !hasActorCraftingImplementation(runtime, 'updateFusionWindow')
  )
    return;
  const game = runtime.state.game,
    randomState = game.随机数状态,
    commitToken = entry.commitToken;
  entry.refreshing = true;
  try {
    // Recovery refreshes only the original view; it never retries a native intent.
    runLocalCraftingOperation(runtime, 'updateFusionWindow');
  } finally {
    entry.refreshing = false;
    if (runtime.state.game === game && entries.get(runtime) === entry && entry.commitToken === commitToken)
      game.随机数状态 = randomState;
  }
}

/** A full render may reenter through native display/focus hooks; its old writes then stop. */
export function beginNetworkFusionWindowRender(runtime) {
  if (!online(runtime)) return null;
  const entry = entries.get(runtime),
    binding = entry?.binding,
    token = {};
  windowRenders.set(runtime, token);
  const owns = () => windowRenders.get(runtime) === token && bound(runtime, entry, binding);
  return {
    current: owns,
    complete() {
      if (owns() && current(runtime, entry, binding)) entry.needsView = false;
    },
  };
}

/** null selects the untouched single-player/v1 path. A v2 click never stages or spends locally. */
export function requestNetworkFusion(
  runtime,
  kind,
  data = {},
  expected = entries.get(runtime),
  binding = expected?.binding,
  fromQueue = false,
) {
  if (runtime.state.network?.联机模式 && runtime.session?.ready === false) return false;
  if (!online(runtime)) return null;
  if (!current(runtime, expected, binding)) return false;
  if (expected.pending || (expected.adds.length && kind !== 'add') ||
      (!fromQueue && queuedActions.get(runtime)?.length)) {
    const queued = queuedActions.get(runtime)?.length > 0;
    if (kind === 'execute') return false;
    if (
      !queued &&
      expected.pending?.command.type === 'fuseRemove' &&
      kind === 'remove' &&
      expected.pending.command.index === data.index &&
      data.all !== true
    )
      return true;
    return queueNetworkFusionAction(runtime, expected, kind, data);
  }
  const action = { sessionId: expected.sessionId, revision: expected.revision };
  let slot;
  if (kind === 'add') {
    const item = data.item;
    if (!item || binding.inventory.get(item.唯一标识) !== item || item.是否隐藏 || !(item.堆叠数量 > 0))
      return false;
    slot = previewSlot(runtime, expected, item);
    if (slot < 0) return false;
    // The Host consumes exactly one workbench revision per successful insertion.
    action.revision += expected.adds.length;
    Object.assign(action, { type: 'fuseAdd', id: String(item.唯一标识) });
  } else if (kind === 'remove') {
    if (data.all === true) {
      if (!binding.slots.some(Boolean)) return false;
      Object.assign(action, { type: 'fuseRemove', all: true });
    } else {
      if (!Number.isSafeInteger(data.index) || data.index < 0 || data.index > 3 || !binding.slots[data.index])
        return false;
      Object.assign(action, { type: 'fuseRemove', index: data.index });
    }
  } else if (kind === 'execute') {
    if (!binding.preview) return false;
    action.type = 'fuseExec';
  } else return false;
  if (!current(runtime, expected, binding) || expected.pending) return false;
  const pending = {
    command: Object.freeze(action),
    expectedSeq: expected.protocol.lastSeq + 1,
    seq: null,
    action: null,
    session: expected.session,
    protocol: expected.protocol,
    sending: true,
    rejected: false,
  };
  expected.pending = pending;
  try {
    const sent = expected.session.send('playerAction', action) !== false;
    if (sent && kind === 'add' && pending.action && expected.pending === pending &&
        entries.get(runtime) === expected && !pending.rejected) {
      expected.pending = null;
      expected.adds.push({
        seq: pending.seq, action: pending.action, command: pending.command, slot,
        item: data.item, icon: data.item.显示图标 || data.item.图标 || '+',
      });
      showPendingMaterials(runtime, expected.adds);
    }
    // Outgoing captured the exact stamped action before a synchronous response could arrive.
    // This return owns only its pending operation, never a newer entry or recovered attempt.
    if (
      entries.get(runtime) === expected &&
      expected.pending === pending &&
      !pending.rejected &&
      (!sent || pending.action === null)
    )
      expected.pending = null;
    return sent;
  } catch (error) {
    if (entries.get(runtime) === expected && expected.pending === pending) expected.pending = null;
    throw error;
  } finally {
    pending.sending = false;
    syncFusionOutput(runtime);
  }
}

function queueNetworkFusionAction(runtime, entry, kind, data = {}) {
  if (!current(runtime, entry, entry.binding)) return false;
  if (kind === 'add') {
    const item = data.item;
    if (!item || entry.binding.inventory.get(item.唯一标识) !== item || item.是否隐藏 || !(item.堆叠数量 > 0))
      return false;
  } else if (kind === 'remove') {
    if (data.all !== true && (!Number.isSafeInteger(data.index) || data.index < 0 || data.index > 3))
      return false;
  } else return false;
  let queue = queuedActions.get(runtime);
  if (!queue) queuedActions.set(runtime, (queue = []));
  if (queue.length >= MAX_QUEUED_ACTIONS) {
    runtime.rules.notifications?.显示通知?.call(void 0, '融合操作较多，请等当前操作完成后再试。', '警告');
    return false;
  }
  queue.push({
    kind,
    data: kind === 'add' ? { itemId: String(data.item.唯一标识) } : { ...data },
    session: entry.session,
    protocol: entry.protocol,
    sessionId: entry.sessionId,
  });
  showQueuedFusionActions(runtime, queue);
  return true;
}

function flushQueuedFusionActions(runtime) {
  const queue = queuedActions.get(runtime);
  if (!queue?.length) return;
  const entry = entries.get(runtime);
  if (!entry || queue.some((intent) =>
    intent.session !== entry.session ||
    intent.protocol !== entry.protocol ||
    intent.sessionId !== entry.sessionId
  )) {
    clearQueuedFusionActions(runtime);
    return;
  }
  if (entry.pending || entry.adds.length || !current(runtime, entry, entry.binding)) return;
  while (queue.length && entries.get(runtime) === entry && !entry.pending && !entry.adds.length) {
    const intent = queue.shift();
    showQueuedFusionActions(runtime, queue);
    const data = intent.kind === 'add'
      ? { item: [...entry.actor.inventory.values()].find((item) => String(item.唯一标识) === intent.data.itemId) }
      : intent.data;
    if (requestNetworkFusion(runtime, intent.kind, data, entry, entry.binding, true)) return;
  }
  if (!queue.length) clearQueuedFusionActions(runtime);
}

/** Capture the displayed revision before the native zero-delay click callback is scheduled. */
export function captureNetworkFusionAction(runtime, kind, data) {
  if (!online(runtime))
    return runtime.state.network?.联机模式 && runtime.session?.ready === false ? () => false : null;
  const entry = entries.get(runtime),
    binding = entry?.binding,
    displayed = data ? Object.freeze({ ...data }) : undefined;
  return () => requestNetworkFusion(runtime, kind, displayed, entry, binding);
}

export function renderNetworkFusionPreview(runtime) {
  if (!online(runtime)) return false;
  const output = runtime.platform.document.getElementById('融合输出格子');
  if (!output) return true;
  const entry = entries.get(runtime),
    binding = entry?.binding,
    result = runtime.state.game.融合结果,
    token = {};
  previewRenders.set(runtime, token);
  const owns = () =>
    previewRenders.get(runtime) === token && entries.get(runtime) === entry && entry?.binding === binding;
  const valid = current(runtime, entry, binding) && binding.preview && result;
  const rendered = entry?.rendered;
  if (
    valid &&
    rendered?.output === output &&
    rendered.binding === binding &&
    rendered.result === result &&
    output.firstElementChild === rendered.element
  ) {
    const execute = captureNetworkFusionAction(runtime, 'execute', {});
    output.onclick = () => runtime.platform.setTimeout(execute, 0);
    return true;
  }
  output.innerHTML = '';
  if (!owns()) return true;
  output.onclick = null;
  if (!owns()) return true;
  if (!current(runtime, entry, binding) || !binding.preview || !result) return true;
  const element = result.生成显示元素('融合');
  if (!owns() || !current(runtime, entry, binding)) return true;
  element.style.cursor = 'pointer';
  if (binding.preview.note) {
    const note = runtime.platform.document.createElement('div');
    if (!owns()) return true;
    note.textContent = binding.preview.note;
    note.style.color = 'cyan';
    element.appendChild(note);
  }
  if (!owns() || !current(runtime, entry, binding)) return true;
  output.appendChild(element);
  if (!owns() || !current(runtime, entry, binding)) return true;
  const execute = captureNetworkFusionAction(runtime, 'execute', {});
  output.onclick = () => runtime.platform.setTimeout(execute, 0);
  if (owns()) entry.rendered = { output, binding, result, element };
  return true;
}
