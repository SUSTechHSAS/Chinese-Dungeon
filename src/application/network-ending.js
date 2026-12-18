import { getLocalActor } from './actor-directory.js';
import { hasNativePlayerAuthority, retireNetworkPlayerInput } from './network-player-lifecycle.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import {
  ENDING_DEFEAT_CAPABILITY,
  isEndingView,
  isEndingConfirmData,
} from '../features/network/ending-state.js';
import { createNativeEndingView } from '../ui/player/native-ending.js';

const active = new WeakMap(),
  committed = new WeakMap(),
  watched = new WeakMap(),
  disposed = new WeakSet();
const positive = (value) => Number.isSafeInteger(value) && value > 0;

function native(runtime) {
  return (
    runtime.disposed !== true &&
    !disposed.has(runtime) &&
    hasNativePlayerAuthority(runtime) &&
    runtime.session?.protocol?.enabled === true &&
    runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true
  );
}

function supported(runtime, data) {
  return data?.version !== 2 || runtime.session?.hasCapability?.(ENDING_DEFEAT_CAPABILITY) === true;
}

function roots(runtime) {
  return {
    state: runtime.state,
    world: runtime.state.world,
    dungeon: runtime.state.world.地牢,
    player: runtime.state.player,
    game: runtime.state.game,
    ui: runtime.state.ui,
    network: runtime.state.network,
    directory: runtime.players,
    actor: getLocalActor(runtime),
    session: runtime.session,
    protocol: runtime.session?.protocol,
    floor: runtime.state.world.当前层数,
    you: runtime.state.network.本地玩家ID,
  };
}

function sameRoots(left, right) {
  return !!left && Object.keys(right).every((key) => Object.is(left[key], right[key]));
}

function freezeView(input) {
  if (input === null) return null;
  const value = structuredClone(input);
  for (const member of value.participants) Object.freeze(member);
  Object.freeze(value.participants);
  Object.freeze(value.statistics);
  if (value.rating !== null) Object.freeze(value.rating);
  return Object.freeze(value);
}

function warning(runtime, error) {
  try {
    runtime.platform.console?.warn?.('联机结算界面刷新失败', error);
  } catch {}
}

/** Retire only owned DOM and pending UI intentions; no phase, host lock or reward is changed. */
export function cancelNetworkEnding(runtime) {
  const entry = active.get(runtime);
  if (!entry) return false;
  active.delete(runtime);
  entry.pending = null;
  const view = entry.view;
  entry.view = null;
  try {
    view?.remove();
  } catch (error) {
    warning(runtime, error);
  }
  return true;
}

function matches(action, pending) {
  return (
    action?.type === 'confirmAction' &&
    action.action === 'continueAdventure' &&
    action.data === pending.data &&
    action.seq === pending.expectedSeq &&
    positive(action.seq)
  );
}

function releasePending(runtime, entry, pending, message) {
  if (active.get(runtime) !== entry || entry.pending !== pending) return;
  entry.pending = null;
  try {
    entry.view?.pending(false);
    if (active.get(runtime) === entry) entry.view?.error(message);
  } catch (error) {
    warning(runtime, error);
  }
}

export function installNetworkEnding(runtime) {
  if (watched.has(runtime)) return;
  const reset = () => {
    committed.delete(runtime);
    cancelNetworkEnding(runtime);
  };
  const off = ['protocol:reset', 'session:connecting', 'session:disconnected'].map((event) =>
    runtime.events?.on?.(event, reset),
  );
  off.push(
    runtime.events?.on?.('protocol:gap', () => {
      // Keep the last committed receipt for an incremental resync, never its old callbacks or vote.
      cancelNetworkEnding(runtime);
    }),
    runtime.events?.on?.('protocol:cancelled', () => cancelNetworkEnding(runtime)),
    runtime.events?.on?.('protocol:snapshot', ({ event } = {}) => {
      // Native snapshots emit this AFTER the bundle commits. Retire DOM, not that new receipt.
      if (event === 'stateSnapshot') cancelNetworkEnding(runtime);
      else reset();
    }),
    runtime.events?.on?.('protocol:synchronized', () => syncNetworkEnding(runtime)),
    runtime.events?.on?.('network:outgoing', ({ event, args } = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending,
        action = args?.[0];
      if (event !== 'playerAction' || !pending?.sending || pending.seq !== null || !matches(action, pending))
        return;
      // Bind the exact stamped action before transport delivery; another action cannot lend its seq.
      pending.seq = action.seq;
      if (pending.earlyRejection?.seq === pending.seq)
        releasePending(runtime, entry, pending, '服务器拒绝了本次确认，请等待最新结算状态后重试。');
    }),
    runtime.events?.on?.('protocol:rejected', (data = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending;
      if (!pending || !positive(data.seq)) return;
      if (pending.seq === data.seq)
        releasePending(runtime, entry, pending, '服务器拒绝了本次确认，请等待最新结算状态后重试。');
      else if (pending.sending && pending.seq === null && matches(data.action, pending))
        pending.earlyRejection = data;
    }),
    runtime.events?.on?.('network:incoming', ({ event, args } = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending,
        message = args?.[0];
      if (event !== 'actionAck' || !pending || !positive(message?.seq) || message.seq !== pending.seq) return;
      // An ACK can release busy UI, but never manufactures consent or continues the adventure.
      releasePending(runtime, entry, pending, '操作已处理；你的同意状态以服务器最新队伍确认结果为准。');
    }),
  );
  watched.set(runtime, off);
  runtime.onDispose?.(() => {
    disposed.add(runtime);
    reset();
    for (const stop of off) stop?.();
    watched.delete(runtime);
  });
}

/** Private self hydration is complete before this publishes its ending receipt. */
export function commitNetworkEndingState(runtime, { full, endingChanged, ending = null, ackSeq }) {
  if (!native(runtime)) {
    committed.delete(runtime);
    cancelNetworkEnding(runtime);
    return;
  }
  installNetworkEnding(runtime);
  if (ending !== null && (!isEndingView(ending) || !supported(runtime, ending))) {
    committed.delete(runtime);
    cancelNetworkEnding(runtime);
    warning(runtime, new TypeError('Invalid committed ending receipt'));
    return;
  }
  const previous = committed.get(runtime),
    key = ending === null ? null : JSON.stringify(ending),
    data = previous?.key === key ? previous.data : freezeView(ending);
  committed.set(runtime, { origin: roots(runtime), data, key });
  if (full || endingChanged || previous?.data?.active !== data?.active) retireNetworkPlayerInput(runtime);
  const entry = active.get(runtime);
  if (full || !data?.active || (entry && !entry.current())) {
    cancelNetworkEnding(runtime);
    return;
  }
  const pending = entry?.pending;
  if (pending && positive(pending.seq) && Number.isSafeInteger(ackSeq) && ackSeq >= pending.seq)
    releasePending(runtime, entry, pending, '操作已处理；当前同意状态仍以服务器队伍确认结果为准。');
}

/** An active committed receipt may open the original panel. Closed receipts never auto-open. */
export function syncNetworkEnding(runtime, render = createNativeEndingView) {
  const receipt = committed.get(runtime),
    data = receipt?.data;
  let entry;
  try {
    if (
      !native(runtime) ||
      !data?.active ||
      !supported(runtime, data) ||
      !sameRoots(receipt.origin, roots(runtime)) ||
      data.floor !== runtime.state.world.当前层数 ||
      runtime.state.game.游戏状态 !== '胜利' ||
      runtime.session.ready !== true
    ) {
      cancelNetworkEnding(runtime);
      return false;
    }
    entry = active.get(runtime);
    if (entry?.current() && entry.data === data) return true;
    cancelNetworkEnding(runtime);
    if (active.has(runtime)) return false;
    const origin = receipt.origin,
      session = origin.session,
      protocol = origin.protocol;
    entry = { data, origin, view: null, pending: null };
    entry.live = () => {
      try {
        const next = committed.get(runtime);
        return (
          active.get(runtime) === entry &&
          native(runtime) &&
          supported(runtime, data) &&
          next?.data === data &&
          sameRoots(next.origin, roots(runtime)) &&
          sameRoots(origin, roots(runtime)) &&
          runtime.state.game.游戏状态 === '胜利' &&
          runtime.state.world.当前层数 === data.floor
        );
      } catch {
        return false;
      }
    };
    entry.current = () => entry.live() && session.ready === true;
    const submit = (accept) => {
      const participant = data.participants.find((member) => member.id === origin.you);
      if (
        typeof accept !== 'boolean' ||
        accept === data.consent ||
        data.kind === 'hardcoreDefeat' ||
        !data.canContinue ||
        !participant ||
        (accept && !participant.available) ||
        entry.pending
      )
        return false;
      if (!entry.current()) {
        if (active.get(runtime) === entry) cancelNetworkEnding(runtime);
        return false;
      }
      const body = Object.freeze({ id: data.id, revision: data.revision, accept });
      if (!isEndingConfirmData(body)) return false;
      const pending = {
        data: body,
        seq: null,
        expectedSeq: null,
        sending: false,
        earlyRejection: null,
      };
      entry.pending = pending;
      try {
        entry.view?.pending(true);
        const send = session.send;
        if (!entry.current() || entry.pending !== pending || typeof send !== 'function') {
          releasePending(runtime, entry, pending, '当前结算已失效，请等待服务器更新。');
          return false;
        }
        pending.expectedSeq = protocol.lastSeq + 1;
        if (!positive(pending.expectedSeq)) {
          releasePending(runtime, entry, pending, '动作序号已用尽，请重新同步。');
          return false;
        }
        if (!entry.current() || entry.pending !== pending) {
          releasePending(runtime, entry, pending, '当前结算已失效，请等待服务器更新。');
          return false;
        }
        pending.sending = true;
        const sent =
          Reflect.apply(send, session, [
            'playerAction',
            { type: 'confirmAction', action: 'continueAdventure', data: body },
          ]) !== false;
        if (!sent) releasePending(runtime, entry, pending, '确认未发出，请等待连接恢复后重试。');
        return sent;
      } catch {
        releasePending(runtime, entry, pending, '确认发送失败，请等待连接恢复后重试。');
        return false;
      } finally {
        pending.sending = false;
      }
    };
    const leave = () => {
      if (!entry.live()) return false;
      try {
        const disconnect = session.disconnect;
        if (typeof disconnect !== 'function' || !entry.live()) return false;
        // Explicit leave only: no local reset, offline export, publish, floor jump or sequence rewrite.
        Reflect.apply(disconnect, session, []);
        return true;
      } catch (error) {
        warning(runtime, error);
        return false;
      }
    };
    active.set(runtime, entry);
    entry.view = render(runtime.platform.document, data, submit, leave, {
      current: entry.current,
      you: origin.you,
    });
    if (!entry.current()) {
      if (active.get(runtime) === entry) cancelNetworkEnding(runtime);
      else entry.view?.remove();
      return false;
    }
    entry.view?.pending(entry.pending !== null);
    if (!entry.current()) {
      if (active.get(runtime) === entry) cancelNetworkEnding(runtime);
      else entry.view?.remove();
      return false;
    }
    return true;
  } catch (error) {
    // A stale render failure must not retire a newer view opened by re-entrant presentation.
    if (entry && active.get(runtime) === entry) cancelNetworkEnding(runtime);
    else {
      try {
        entry?.view?.remove();
      } catch {}
    }
    warning(runtime, error);
    return false;
  }
}
