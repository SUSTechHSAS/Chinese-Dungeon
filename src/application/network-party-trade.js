import { getLocalActor } from './actor-directory.js';
import { partyActions } from '../features/network/party.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import { isTradeView, MAX_TRADE_ITEMS } from '../features/network/trade-state.js';
import { createPartyTradeView } from '../ui/party-trade.js';
import { acquireNetworkModalInput } from './network-modal-input.js';
import { readTradeEquipmentState } from './world-trade-equipment.js';

const active = new WeakMap();
const openings = new WeakMap();
const watched = new WeakSet();
const disposed = new WeakSet();
const counter = (value) => Number.isSafeInteger(value) && value >= 1;
const itemId = (value) =>
  typeof value === 'string' && value.length <= 256 && value.startsWith('Symbol(') && value.endsWith(')');
const sameIds = (left, right) => left.length === right.length && left.every((id) => right.includes(id));

/** Negotiated native clients only; a legacy v2 relay keeps its existing invitation UI. */
export function isNetworkPartyTradeRuntime(runtime) {
  return (
    runtime.state.network.联机模式 === true &&
    runtime.session?.protocol?.enabled === true &&
    runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true
  );
}

function inventoryChoices(runtime) {
  const actor = getLocalActor(runtime);
  const entries = new Map();
  const equipmentItems = new Set(actor.equipment.values());
  const activeItems = new Set([...actor.activePets, ...actor.activeScrolls]);
  for (const item of actor.inventory.values()) {
    if (!item?.唯一标识 || item.是否隐藏 || item.是否为隐藏物品 || activeItems.has(item)) continue;
    if ((item.已装备 || equipmentItems.has(item)) && readTradeEquipmentState(actor, item)?.equipped !== true)
      continue;
    const id = String(item.唯一标识);
    if (!itemId(id) || entries.has(id)) continue;
    const name = typeof item.名称 === 'string' && item.名称 ? item.名称 : '未命名物品';
    const icon =
      typeof item.显示图标 === 'string' && item.显示图标
        ? item.显示图标
        : typeof item.图标 === 'string' && item.图标
          ? item.图标
          : '□';
    entries.set(id, {
      item,
      summary: {
        id,
        name,
        icon,
        count: counter(item.堆叠数量) ? item.堆叠数量 : 1,
        attachments: [],
        equipped: item.已装备 === true,
      },
    });
  }
  return entries;
}

function selectIds(runtime, ids) {
  if (
    !Array.isArray(ids) ||
    ids.length > MAX_TRADE_ITEMS ||
    !ids.every(itemId) ||
    new Set(ids).size !== ids.length
  )
    return null;
  const available = inventoryChoices(runtime);
  return ids.every((id) => available.has(id)) ? ids.slice() : null;
}

function live(runtime, entry) {
  const actor = getLocalActor(runtime);
  return (
    !disposed.has(runtime) &&
    active.get(runtime) === entry &&
    isNetworkPartyTradeRuntime(runtime) &&
    runtime.session === entry.session &&
    runtime.session.protocol === entry.protocol &&
    actor === entry.actor &&
    runtime.state.network.本地玩家ID === entry.you &&
    runtime.state.world === entry.world &&
    runtime.state.world.当前层数 === entry.floor &&
    !runtime.state.ui.死亡界面已显示 &&
    actor.attributes.当前生命值 > 0
  );
}

function ready(runtime, entry) {
  return live(runtime, entry) && entry.session.ready !== false;
}

function quoteKey(data) {
  const summary = (item) => [
    item.id,
    item.name,
    item.icon,
    item.count,
    (item.attachments ?? []).map((part) => [part.id, part.name, part.icon, part.count]),
  ];
  return JSON.stringify([
    data.floor,
    data.sides.map((side) => [side.id, side.name, side.items.map(summary)]),
  ]);
}

function copyTradeView(data) {
  return {
    type: 'trade',
    offerId: data.offerId,
    offerRevision: data.offerRevision,
    you: data.you,
    closed: false,
    floor: data.floor,
    sides: data.sides.map((side) => ({
      id: side.id,
      name: side.name,
      accepted: side.accepted,
      items: side.items.map((item) => ({
        id: item.id,
        name: item.name,
        icon: item.icon,
        count: item.count,
        attachments: item.attachments.map((part) => ({
          id: part.id,
          name: part.name,
          icon: part.icon,
          count: part.count,
        })),
      })),
    })),
  };
}

/** Snapshot/reset cleanup is silent: closing an obsolete view never cancels a retained host trade. */
export function cancelNetworkPartyTrade(runtime, opening = null) {
  openings.set(runtime, opening);
  const entry = active.get(runtime);
  if (!entry) return false;
  active.delete(runtime);
  entry.pending = null;
  entry.token = null;
  const input = entry.input;
  entry.input = null;
  try {
    entry.view?.dispose();
  } finally {
    input?.release();
  }
  return true;
}

function release(runtime, entry, pending, message = '') {
  if (active.get(runtime) !== entry || entry.pending !== pending) return;
  entry.pending = null;
  entry.status = message;
  render(runtime, entry);
}

function matches(action, expected) {
  if (
    !action ||
    action.type !== expected.type ||
    action.offerId !== expected.offerId ||
    action.offerRevision !== expected.offerRevision
  )
    return false;
  return action.type === 'tradeRespond'
    ? action.accept === expected.accept
    : action.targetId === expected.targetId &&
        Array.isArray(action.itemIds) &&
        action.itemIds.length === expected.itemIds.length &&
        action.itemIds.every((id, index) => id === expected.itemIds[index]);
}

const tradeRejections = new Map([
  ['BUSY', '当前有人正在执行其他操作，请结束操作后重试。'],
  ['NO_TARGET', '队友当前无法交易，请确认对方在线、未倒地且与你在同一层。'],
  ['NOT_READY', '双方的联机状态尚未就绪，请等待同步完成后重试。'],
  ['STALE_TRADE', '交易报价已变化或过期，请核对最新报价后重新提交。'],
  ['ITEM_LIMIT', '报价物品或随附物品过多，请减少物品后重试。'],
  ['OFFER_LIMIT', '服务器暂时无法接受更多交易报价，请稍后重新发起交易。'],
  ['INVALID_ITEMS', '所选物品已变化或无法交易，请重新选择。'],
  ['TIMER_LIMIT', '服务器暂时无法创建交易，请稍后重试。'],
  ['INVALID_TRADE', '本次交易请求无效，请关闭窗口后重新发起交易。'],
  ['NO_OFFER', '这笔交易已结束，请重新发起交易。'],
  ['TRADE_SETTLED', '这笔交易已经完成，请查看背包，勿重复提交。'],
  ['UNSUPPORTED_ITEM', '报价中有当前无法安全转交的物品，请更换物品后重试。'],
  ['INVENTORY_FULL', '有一方背包空间不足，请双方整理背包后重试。'],
  ['ITEM_BUSY', '物品正在生效、使用中或存在状态冲突，请先停用相关效果，或更换物品后重试。'],
]);

function rejectionMessage(data) {
  return tradeRejections.get(data.code) ?? '本次交易未能完成，请检查双方状态和报价后重试。';
}

function watch(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = ['protocol:reset', 'protocol:snapshot'].map((event) =>
    runtime.events.on(event, () => cancelNetworkPartyTrade(runtime)),
  );
  off.push(
    runtime.events.on('network:outgoing', ({ event, args } = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending,
        action = args?.[0];
      if (
        !pending?.sending ||
        pending.seq !== null ||
        event !== 'playerAction' ||
        !counter(action?.seq) ||
        action.seq !== pending.expectedSeq ||
        !matches(action, pending.action)
      )
        return;
      // The event contains this intent's actual stamp, before transport or synchronous rejection.
      pending.seq = action.seq;
      if (pending.earlyRejection?.seq === pending.seq)
        release(runtime, entry, pending, rejectionMessage(pending.earlyRejection));
    }),
  );
  off.push(
    runtime.events.on('protocol:rejected', (data = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending;
      if (!pending || !counter(data.seq)) return;
      if (pending.seq === data.seq) release(runtime, entry, pending, rejectionMessage(data));
      else if (
        pending.sending &&
        pending.seq === null &&
        pending.expectedSeq === data.seq &&
        matches(data.action, pending.action)
      )
        pending.earlyRejection = data;
    }),
  );
  runtime.onDispose?.(() => {
    disposed.add(runtime);
    cancelNetworkPartyTrade(runtime);
    for (const stop of off) stop?.();
    watched.delete(runtime);
  });
}

function render(runtime, entry) {
  if (active.get(runtime) !== entry || !entry.view) return false;
  const choices = inventoryChoices(runtime);
  const inventory = [...choices.values()].map((value) => value.summary);
  const data = entry.data;
  const own = data?.sides.find((side) => side.id === entry.you);
  const dirty = Boolean(
    data &&
      !sameIds(
        entry.draftIds,
        own.items.map((item) => item.id),
      ),
  );
  const unavailable = entry.draftIds.some((id) => !choices.has(id));
  const disabled = !ready(runtime, entry);
  const pending = Boolean(entry.pending);
  const token = { data, mode: entry.mode };
  entry.token = token;
  const defaultStatus =
    entry.mode === 'picker'
      ? '先选择至少一件自己的物品，再发出交易请求。'
      : dirty
        ? '报价已修改；请先提交。提交后双方需要重新确认。'
        : own.accepted
          ? '你已确认当前报价，等待队友确认；仍可修改报价或取消交易。'
          : '检查双方报价，确认后等待队友；只有服务器会完成交换。';
  const pendingStatus =
    entry.pending?.kind === 'confirm'
      ? '已发送确认，等待服务器和队友。'
      : entry.pending?.kind === 'cancel'
        ? '正在取消交易，等待服务器。'
        : '正在提交报价，等待服务器。';
  entry.view.update({
    mode: entry.mode,
    data,
    peerName: entry.peerName,
    inventory,
    selectedIds: entry.draftIds.slice(),
    dirty,
    pending,
    disabled,
    status: disabled
      ? '联机状态正在恢复，暂时不能提交交易操作。'
      : unavailable
        ? '所选物品已不在自己的背包中，请重新选择。'
        : pending
          ? pendingStatus
          : entry.status || defaultStatus,
    offerDisabled:
      disabled ||
      pending ||
      unavailable ||
      entry.draftIds.length > MAX_TRADE_ITEMS ||
      (entry.mode === 'picker' ? entry.draftIds.length === 0 : !dirty),
    confirmDisabled:
      disabled ||
      pending ||
      dirty ||
      !data ||
      own.accepted ||
      data.sides.every((side) => side.items.length === 0),
    cancelDisabled: pending || (entry.mode === 'trade' && disabled),
    onSelect: (ids) => changeSelection(runtime, entry, token, ids),
    onOffer: () => submit(runtime, entry, token),
    onConfirm: () => respond(runtime, entry, token, true),
    onCancel: () => {
      if (active.get(runtime) !== entry || entry.token !== token) return false;
      return entry.mode === 'picker'
        ? cancelNetworkPartyTrade(runtime)
        : respond(runtime, entry, token, false);
    },
  });
  return active.get(runtime) === entry;
}

function createEntry(runtime, mode, targetId, peerName, ids, data = null) {
  const opening = {};
  cancelNetworkPartyTrade(runtime, opening);
  if (openings.get(runtime) !== opening) return false;
  watch(runtime);
  const entry = {
    mode,
    targetId,
    peerName,
    data,
    draftIds: ids.slice(),
    status: '',
    pending: null,
    token: null,
    session: runtime.session,
    protocol: runtime.session.protocol,
    actor: getLocalActor(runtime),
    world: runtime.state.world,
    floor: runtime.state.world.当前层数,
    you: runtime.state.network.本地玩家ID,
    view: null,
    input: null,
  };
  active.set(runtime, entry);
  let input = null;
  try {
    input = acquireNetworkModalInput(runtime);
    if (active.get(runtime) !== entry || !input) {
      input?.release();
      if (active.get(runtime) === entry) cancelNetworkPartyTrade(runtime);
      return false;
    }
    entry.input = input;
    const view = createPartyTradeView(runtime.platform, { canFocus: input.canFocus });
    if (active.get(runtime) !== entry) {
      view.dispose();
      input.release();
      return false;
    }
    entry.view = view;
    return render(runtime, entry);
  } catch (error) {
    if (active.get(runtime) === entry) cancelNetworkPartyTrade(runtime);
    input?.release();
    throw error;
  }
}

/** A teammate button opens selection only. It never offers the whole inventory implicitly. */
export function beginNetworkPartyTrade(runtime, targetId, itemIds = []) {
  if (
    disposed.has(runtime) ||
    !isNetworkPartyTradeRuntime(runtime) ||
    runtime.session.ready === false ||
    typeof runtime.state.network.本地玩家ID !== 'string' ||
    typeof targetId !== 'string' ||
    targetId === runtime.state.network.本地玩家ID ||
    runtime.state.ui.死亡界面已显示 ||
    !(getLocalActor(runtime).attributes.当前生命值 > 0)
  )
    return false;
  const teammate = (runtime.state.network.其他玩家列表 ?? []).find((player) => player.id === targetId);
  if (!teammate || teammate.倒地) return false;
  const ids = selectIds(runtime, itemIds);
  if (!ids) return false;
  const existing = active.get(runtime);
  if (existing && live(runtime, existing) && existing.targetId === targetId) {
    if (ids.length && !existing.pending)
      changeSelection(runtime, existing, existing.token, [...new Set([...existing.draftIds, ...ids])]);
    existing.view?.focus();
    return true;
  }
  if (existing?.mode === 'trade' && live(runtime, existing)) return false;
  if (getLocalActor(runtime).attributes.允许移动 > 0) return false;
  return createEntry(runtime, 'picker', targetId, teammate.名称 || '队友', ids);
}

/** The inventory shortcut supplies one still-owned top-level item, not an executable item DTO. */
export function offerNetworkPartyTradeItem(runtime, targetId, item) {
  if (!item?.唯一标识) return false;
  const id = String(item.唯一标识);
  if (inventoryChoices(runtime).get(id)?.item !== item) return false;
  return beginNetworkPartyTrade(runtime, targetId, [id]);
}

function changeSelection(runtime, entry, token, ids) {
  if (entry.token !== token || !ready(runtime, entry) || entry.pending) return false;
  const selected = selectIds(runtime, ids);
  if (!selected) {
    entry.status = `只能选择自己背包中的物品，一次最多 ${MAX_TRADE_ITEMS} 件。`;
    render(runtime, entry);
    return false;
  }
  entry.draftIds = selected;
  entry.status = '';
  return render(runtime, entry);
}

function request(runtime, entry, token, kind, action) {
  if (!action || entry.token !== token || !ready(runtime, entry) || entry.pending) return false;
  const pending = { action, kind, seq: null, expectedSeq: null, sending: false, earlyRejection: null };
  entry.pending = pending;
  entry.status = '';
  render(runtime, entry);
  // Rendering can synchronously retire/rebase the view; never send the old button's intention.
  if (
    !ready(runtime, entry) ||
    entry.pending !== pending ||
    entry.data !== token.data ||
    entry.mode !== token.mode
  ) {
    release(runtime, entry, pending);
    return false;
  }
  pending.expectedSeq = entry.protocol.lastSeq + 1;
  if (!counter(pending.expectedSeq)) {
    release(runtime, entry, pending, '动作序号已用尽，请重新同步。');
    return false;
  }
  pending.sending = true;
  try {
    const sent = entry.session.send('playerAction', action) !== false;
    if (!sent) release(runtime, entry, pending, '交易操作未发出，请等待连接恢复后重试。');
    return sent;
  } catch (error) {
    release(runtime, entry, pending, '发送失败，正在恢复联机状态。');
    throw error;
  } finally {
    pending.sending = false;
  }
}

function submit(runtime, entry, token) {
  if (entry.token !== token || !ready(runtime, entry) || entry.pending) return false;
  const ids = selectIds(runtime, entry.draftIds);
  if (!ids || (entry.mode === 'picker' && (!ids.length || entry.actor.attributes.允许移动 > 0))) return false;
  if (
    entry.mode === 'trade' &&
    sameIds(
      ids,
      entry.data.sides.find((side) => side.id === entry.you).items.map((item) => item.id),
    )
  )
    return false;
  const action =
    entry.mode === 'picker'
      ? partyActions.tradeOffer(entry.targetId, ids)
      : partyActions.tradeOffer(entry.targetId, ids, entry.data.offerId, entry.data.offerRevision);
  return request(runtime, entry, token, 'offer', action);
}

/** Production submission facade: supplied IDs edit only the local selection before sending it. */
export function submitNetworkPartyTradeOffer(runtime, itemIds) {
  const entry = active.get(runtime);
  if (!entry || !ready(runtime, entry) || entry.pending) return false;
  if (itemIds !== undefined && !changeSelection(runtime, entry, entry.token, itemIds)) return false;
  return active.get(runtime) === entry && submit(runtime, entry, entry.token);
}

function respond(runtime, entry, token, accept) {
  if (
    entry.token !== token ||
    !ready(runtime, entry) ||
    entry.pending ||
    entry.mode !== 'trade' ||
    typeof accept !== 'boolean'
  )
    return false;
  const own = entry.data.sides.find((side) => side.id === entry.you);
  if (
    accept &&
    (own.accepted ||
      !sameIds(
        entry.draftIds,
        own.items.map((item) => item.id),
      ) ||
      entry.data.sides.every((side) => side.items.length === 0))
  )
    return false;
  return request(
    runtime,
    entry,
    token,
    accept ? 'confirm' : 'cancel',
    partyActions.tradeRespond(entry.data.offerId, accept, entry.data.offerRevision),
  );
}

/** true confirms the exact displayed quote; false explicitly cancels it on the host. */
export function respondNetworkPartyTrade(runtime, accept) {
  const entry = active.get(runtime);
  return entry ? respond(runtime, entry, entry.token, accept) : false;
}

export function openNetworkPartyTrade(runtime, data) {
  if (
    disposed.has(runtime) ||
    !isNetworkPartyTradeRuntime(runtime) ||
    !isTradeView(data) ||
    data.you !== runtime.state.network.本地玩家ID
  )
    return false;
  const entry = active.get(runtime);
  if (data.closed) {
    if (
      entry?.mode === 'trade' &&
      entry.data.offerId === data.offerId &&
      data.offerRevision >= entry.data.offerRevision
    ) {
      const reason = {
        settled: '交易完成，物品已转入双方背包。',
        cancelled: '交易已取消，物品仍由原持有人保管。',
        expired: '交易已超时，物品仍由原持有人保管。',
        'peer-left': '队友已离线，交易取消。',
        'peer-down': '队友已倒地，交易取消。',
      }[data.reason];
      const notify = runtime.rules.notifications?.显示通知;
      cancelNetworkPartyTrade(runtime);
      if (reason) notify?.call(void 0, reason, data.reason === 'settled' ? '成功' : '信息');
    }
    return true;
  }
  if (
    data.floor !== runtime.state.world.当前层数 ||
    runtime.state.ui.死亡界面已显示 ||
    !(getLocalActor(runtime).attributes.当前生命值 > 0)
  )
    return false;
  const next = copyTradeView(data);
  const own = next.sides.find((side) => side.id === next.you);
  const peer = next.sides.find((side) => side.id !== next.you);
  if (entry?.mode === 'trade' && live(runtime, entry) && entry.data.offerId === next.offerId) {
    if (next.offerRevision < entry.data.offerRevision) return false;
    const changed = next.offerRevision > entry.data.offerRevision;
    if (!changed && quoteKey(next) !== quoteKey(entry.data)) {
      runtime.events.emit('network:invalid', {
        event: 'tradeRequest',
        problem: 'same-version trade quote changed',
      });
      runtime.session.requestResync?.({ full: true, reason: 'INVALID_TRADE_QUOTE' });
      entry.status = '交易报价版本异常，正在重新同步。';
      render(runtime, entry);
      return false;
    }
    if (changed) {
      entry.pending = null;
      entry.draftIds = own.items.map((item) => item.id);
      entry.status = '';
    } else if (entry.pending?.kind === 'confirm' && own.accepted) entry.pending = null;
    entry.data = next;
    entry.peerName = peer.name;
    return render(runtime, entry);
  }
  return createEntry(
    runtime,
    'trade',
    peer.id,
    peer.name,
    own.items.map((item) => item.id),
    next,
  );
}

/** Private state updates refresh local choices but never acknowledge an exchange on their own. */
export function refreshNetworkPartyTrade(runtime) {
  const entry = active.get(runtime);
  if (!entry) return false;
  if (!live(runtime, entry)) return cancelNetworkPartyTrade(runtime);
  return render(runtime, entry);
}
