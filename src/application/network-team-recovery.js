import { getLocalActor } from './actor-directory.js';
import { hasNativePlayerAuthority } from './network-player-lifecycle.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import {
  canReconfirmRecovery,
  isTeamRecoveryConfirmData,
  isTeamRecoveryType,
  isTeamRecoveryView,
} from '../features/network/team-recovery-state.js';
import { createNetworkTeamRecoveryView } from '../ui/player/team-recovery.js';

const active = new WeakMap(),
  committed = new WeakMap(),
  closed = new WeakMap(),
  watched = new WeakMap(),
  disposed = new WeakSet();
const positive = (value) => Number.isSafeInteger(value) && value >= 1;
const viewFields = [
  'type',
  'sessionId',
  'proposalRevision',
  'floor',
  'you',
  'accepted',
  'required',
  'remaining',
  'canRespawn',
  'message',
];

function native(runtime) {
  return (
    runtime.disposed !== true &&
    !disposed.has(runtime) &&
    hasNativePlayerAuthority(runtime) &&
    runtime.session?.protocol?.enabled === true &&
    runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true
  );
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
  return left && Object.keys(right).every((key) => Object.is(left[key], right[key]));
}

function committedDown(runtime) {
  const receipt = committed.get(runtime);
  return (
    native(runtime) &&
    receipt?.downed === true &&
    sameRoots(receipt, roots(runtime)) &&
    runtime.state.ui.死亡界面已显示 === true &&
    runtime.state.game.游戏状态 === '死亡界面' &&
    Number.isFinite(getLocalActor(runtime).attributes.当前生命值) &&
    getLocalActor(runtime).attributes.当前生命值 <= 0
  );
}

function warning(runtime, error) {
  try {
    runtime.platform.console?.warn?.('队伍复活确认界面刷新失败', error);
  } catch {}
}

/** Display-only retirement: no local respawn, status cancellation, phase write or host cancellation. */
export function cancelNetworkTeamRecovery(runtime) {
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

function rememberClosed(runtime, sessionId, proposalRevision) {
  const sessions = closed.get(runtime) ?? new Map();
  const revision = Math.max(sessions.get(sessionId) ?? 0, proposalRevision);
  sessions.delete(sessionId);
  sessions.set(sessionId, revision);
  while (sessions.size > 32) sessions.delete(sessions.keys().next().value);
  closed.set(runtime, sessions);
}

function matches(action, pending) {
  return (
    action?.type === 'confirmAction' &&
    action.action === pending.action &&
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

function watch(runtime) {
  if (watched.has(runtime)) return;
  const reset = () => {
    committed.delete(runtime);
    closed.delete(runtime);
    cancelNetworkTeamRecovery(runtime);
  };
  const off = ['protocol:reset', 'session:connecting', 'session:disconnected'].map((event) =>
    runtime.events?.on?.(event, reset),
  );
  off.push(runtime.events?.on?.('protocol:gap', (data) => {
    if (data?.full !== false) reset();
  }));
  off.push(
    runtime.events?.on?.('protocol:snapshot', () => {
      // This event follows a native bundle commit. Keep that receipt, retire only the old view.
      closed.delete(runtime);
      cancelNetworkTeamRecovery(runtime);
    }),
    runtime.events?.on?.('network:outgoing', ({ event, args } = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending,
        action = args?.[0];
      if (event !== 'playerAction' || !pending?.sending || pending.seq !== null || !matches(action, pending))
        return;
      // GameSession has already stamped this exact intention, before the real transport can reject it.
      pending.seq = action.seq;
      if (pending.earlyRejection?.seq === pending.seq)
        releasePending(runtime, entry, pending, '服务器拒绝了本次确认，请等待最新提案后重试。');
    }),
    runtime.events?.on?.('protocol:rejected', (data = {}) => {
      const entry = active.get(runtime),
        pending = entry?.pending;
      if (!pending || !positive(data.seq)) return;
      if (pending.seq === data.seq)
        releasePending(runtime, entry, pending, '服务器拒绝了本次确认，请等待最新提案后重试。');
      else if (pending.sending && pending.seq === null && matches(data.action, pending))
        pending.earlyRejection = data;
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

/** Called only after the entire native state bundle has committed, never during preparation. */
export function commitNetworkTeamRecoveryState(runtime, { full, downed }) {
  if (!native(runtime)) {
    committed.delete(runtime);
    cancelNetworkTeamRecovery(runtime);
    return;
  }
  watch(runtime);
  if (full) {
    closed.delete(runtime);
    cancelNetworkTeamRecovery(runtime);
  }
  committed.set(runtime, { ...roots(runtime), downed });
  const entry = active.get(runtime);
  if (entry && !entry.current()) cancelNetworkTeamRecovery(runtime);
}

/** State refresh never invents a proposal or acknowledges a vote. Only private openUI can do that. */
export function refreshNetworkTeamRecovery(runtime) {
  const entry = active.get(runtime);
  if (!entry) return false;
  if (!entry.current()) {
    cancelNetworkTeamRecovery(runtime);
    return false;
  }
  return true;
}

function invalidRevision(runtime) {
  cancelNetworkTeamRecovery(runtime);
  runtime.events?.emit?.('network:invalid', {
    event: 'openUI',
    problem: 'same-version team recovery proposal changed',
  });
  runtime.session.requestResync?.({ full: true, reason: 'INVALID_TEAM_RECOVERY_PROPOSAL' });
}

/** One immutable server proposal owns one window and one set of button callbacks. */
export function openNetworkTeamRecovery(runtime, input, render = createNetworkTeamRecoveryView) {
  if (!isTeamRecoveryView(input) || !native(runtime)) return false;
  watch(runtime);
  let existing = active.get(runtime);
  if (input.closed === true) {
    if (
      existing?.data.sessionId === input.sessionId &&
      (input.type !== existing.data.type || input.proposalRevision < existing.data.proposalRevision)
    )
      return false;
    rememberClosed(runtime, input.sessionId, input.proposalRevision);
    if (existing?.data.sessionId === input.sessionId) cancelNetworkTeamRecovery(runtime);
    return true;
  }
  if (
    !committedDown(runtime) ||
    runtime.session.ready !== true ||
    input.you !== runtime.state.network.本地玩家ID ||
    input.floor !== runtime.state.world.当前层数 ||
    (closed.get(runtime)?.get(input.sessionId) ?? 0) >= input.proposalRevision
  )
    return false;
  if (existing && !existing.current()) {
    cancelNetworkTeamRecovery(runtime);
    existing = null;
  }
  if (existing?.data.sessionId === input.sessionId) {
    if (input.proposalRevision < existing.data.proposalRevision) return false;
    // A reconnect or departure can legitimately change the online quorum.  The server bumps
    // proposalRevision for that change; only immutable identity fields must remain stable.
    if (!['type', 'floor', 'you'].every((key) => Object.is(existing.data[key], input[key]))) {
      invalidRevision(runtime);
      return false;
    }
    if (input.proposalRevision === existing.data.proposalRevision) {
      if (!viewFields.every((key) => Object.is(existing.data[key], input[key]))) {
        invalidRevision(runtime);
        return false;
      }
      return true;
    }
  }
  const data = Object.freeze(Object.fromEntries(viewFields.map((key) => [key, input[key]])));
  const origin = roots(runtime),
    session = origin.session,
    protocol = origin.protocol;
  if (existing && existing.data.sessionId !== data.sessionId)
    rememberClosed(runtime, existing.data.sessionId, existing.data.proposalRevision);
  cancelNetworkTeamRecovery(runtime);
  // Removal can re-enter presentation. An older opener must not replace that newer owned window.
  if (active.has(runtime)) return false;
  const entry = { data, origin, view: null, pending: null };
  entry.live = () =>
    active.get(runtime) === entry && committedDown(runtime) && sameRoots(origin, roots(runtime));
  entry.current = () => entry.live() && session.ready === true;
  active.set(runtime, entry);
  if (!entry.current()) {
    cancelNetworkTeamRecovery(runtime);
    return false;
  }
  const submit = (action, accept) => {
    const switching = action !== data.type;
    if (
      !isTeamRecoveryType(action) ||
      typeof accept !== 'boolean' ||
      entry.pending ||
      (switching ? !accept :
        (accept === data.accepted && !canReconfirmRecovery(data)) || (accept && !data.canRespawn))
    )
      return false;
    if (!entry.current()) {
      if (active.get(runtime) === entry) cancelNetworkTeamRecovery(runtime);
      return false;
    }
    const body = Object.freeze({
      sessionId: data.sessionId,
      proposalRevision: data.proposalRevision,
      accept,
    });
    if (!isTeamRecoveryConfirmData(body)) return false;
    const pending = {
      action,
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
        releasePending(runtime, entry, pending, '当前提案已失效，请等待服务器更新。');
        if (active.get(runtime) === entry && !entry.current()) cancelNetworkTeamRecovery(runtime);
        return false;
      }
      pending.expectedSeq = protocol.lastSeq + 1;
      if (!positive(pending.expectedSeq)) {
        releasePending(runtime, entry, pending, '动作序号已用尽，请重新同步。');
        return false;
      }
      if (!entry.current() || entry.pending !== pending) {
        releasePending(runtime, entry, pending, '当前提案已失效，请等待服务器更新。');
        return false;
      }
      pending.sending = true;
      const sent =
        Reflect.apply(send, session, ['playerAction', { type: 'confirmAction', action, data: body }]) !==
        false;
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
      // GameSession owns leaveSession, vote retirement and transport teardown; no local reset here.
      Reflect.apply(disconnect, session, []);
      return true;
    } catch (error) {
      warning(runtime, error);
      return false;
    }
  };
  try {
    entry.view = render(
      runtime.platform.document,
      data,
      (accept) => submit(data.type, accept),
      leave,
      () => submit(data.type === 'teamRestart' ? 'teamRecovery' : 'teamRestart', true),
      { enter: existing?.data.sessionId !== data.sessionId },
    );
    if (!entry.current()) {
      if (active.get(runtime) === entry) cancelNetworkTeamRecovery(runtime);
      else entry.view?.remove();
      return false;
    }
    entry.view?.pending(entry.pending !== null);
    if (!entry.current()) {
      if (active.get(runtime) === entry) cancelNetworkTeamRecovery(runtime);
      else entry.view?.remove();
      return false;
    }
    return true;
  } catch (error) {
    if (active.get(runtime) === entry) cancelNetworkTeamRecovery(runtime);
    else entry.view?.remove();
    throw error;
  }
}
