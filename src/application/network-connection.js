import { updateNetworkConnectionIndicator } from '../ui/network-connection-status.js';
import { hideMenuAfterNetworkConnection } from './network-game-initialization.js';
import {
  restoreFailedNetworkDialogConnection,
  retainRetryingNetworkDialogConnection,
  showPendingNetworkConnection,
} from './network-dialog.js';

const dropNotices = new WeakMap();
const sessionRejectionMessages = Object.freeze({
  INVALID_SESSION: '会话凭证无效（INVALID_SESSION），服务器未接受本次重连；不会自动重建已确认的角色。',
  SESSION_EXPIRED: '会话凭证已过期（SESSION_EXPIRED）；不会自动重建已确认的角色，请检查服务器状态。',
  SESSION_IN_USE: '昵称已被另一个连接占用（SESSION_IN_USE）；请先让原连接退出，再用同名续玩。',
  SESSION_PENDING: '该昵称仍在建角或退出清理（SESSION_PENDING），请等待连接完成后再试。',
  SESSION_GONE: '服务器已无法恢复此会话（SESSION_GONE）；不会自动重建已确认的角色。',
  SESSION_LIMIT: '服务器可保留的会话已满（SESSION_LIMIT），请稍候重试。',
  RESUME_RATE_LIMITED: '重连请求过于频繁（RESUME_RATE_LIMITED），请稍候重试。',
  SERVER_CLOSED: '服务器已关闭（SERVER_CLOSED），请启动服务器后重试连接。',
  INVALID_PLAYER_NAME: '请输入有效昵称；同名会恢复同一个角色。',
  CAPABILITY_REQUIRED: '请刷新网页加载最新客户端，再用原昵称连接。',
  ROOM_CLOSED: '服务器房间已经关闭，请查看服务器窗口的错误信息后重试。',
  ROOM_FULL: '这个房间已满，请选择其他房间。',
  NATIVE_RUNTIME_ERROR: '服务器处理游戏时发生错误，请查看服务器窗口的错误信息。',
  NATIVE_WORKER_STARTUP_TIMEOUT: '服务器准备地图超时，本次开局未完成，请查看服务器窗口后重试。',
  NATIVE_WORKER_STARTUP_FAILED: '服务器房间启动失败，请查看服务器窗口的错误信息。',
  NATIVE_WORKER_RPC_TIMEOUT: '服务器处理角色或操作超时，请查看服务器窗口后重试。',
});

function sessionRejectionMessage(runtime, error = undefined) {
  const code = runtime.session?.connectionErrorCode ?? error?.code;
  return typeof code === 'string' && Object.hasOwn(sessionRejectionMessages, code)
    ? sessionRejectionMessages[code]
    : null;
}

/** Tell the player once per disconnection that actions are not reaching the server. */
export function watchDroppedNetworkActions(runtime) {
  if (!runtime.events?.on || dropNotices.has(runtime)) return;
  const notice = { shown: false, awaitingReady: false };
  dropNotices.set(runtime, notice);
  runtime.events.on('network:dropped', ({ reason } = {}) => {
    if (notice.shown || reason === 'MOVE_PENDING') return;
    notice.shown = true;
    const message =
      reason === 'BACKPRESSURE'
        ? '服务器尚未确认先前操作，暂缓发送新操作'
        : reason === 'RESYNC_REQUIRED'
          ? '正在恢复服务器状态，请稍候再操作'
          : '未连接到服务器，操作没有发送';
    runtime.rules.notifications.显示通知.call(void 0, message, '警告');
  });
  runtime.events.on('network:invalid', ({ problem }) =>
    runtime.platform.console?.warn?.(`已忽略服务器消息: ${problem}`),
  );
  runtime.events.on('protocol:apply-error', ({ event, error }) => {
    notice.awaitingReady = true;
    updateNetworkConnectionIndicator(runtime.platform.document, '🟡 正在重新同步', 'block');
    runtime.platform.console?.warn?.(`服务器消息 ${event} 应用失败，正在请求完整状态`, error);
    try {
      runtime.platform.optionalGlobal?.('ChineseDungeonOffline')?.reportStateFailure?.(event, error);
    } catch {
      // An optional local diagnostic must never interfere with recovery.
    }
  });
  runtime.events.on('protocol:state', ({ event }) => {
    try {
      runtime.platform
        .optionalGlobal?.('ChineseDungeonOffline')
        ?.reportStateApplied?.(event, runtime.state.game.游戏状态);
    } catch {
      // Only the post-application diagnostic is observed; no input/gameplay callback runs here.
    }
  });
  runtime.events.on('protocol:snapshot', () => {
    notice.shown = false;
  });
  runtime.events.on('protocol:synchronized', () => {
    notice.shown = false;
    if (notice.awaitingReady && runtime.session?.ready === true) {
      notice.awaitingReady = false;
      hideMenuAfterNetworkConnection(runtime);
      updateNetworkConnectionIndicator(runtime.platform.document, '🟢 已联机', 'block');
    }
  });
}

export function announceNetworkConnectionAttempt(runtime, url) {
  runtime.rules.notifications.显示通知.call(void 0, `正在连接至 ${url}...`, '信息');
}

export function notifySocketInitializationFailure(runtime, error) {
  runtime.rules.notifications.显示通知.call(void 0, 'Socket初始化失败: ' + error.message, '错误');
}

export function applyNetworkConnected(runtime) {
  const notice = dropNotices.get(runtime);
  if (notice) notice.shown = false;
  if (
    showPendingNetworkConnection(runtime, '已连接服务器，正在等待房间与角色就绪…') ||
    runtime.session?.ready === false
  ) {
    if (notice) notice.awaitingReady = true;
    updateNetworkConnectionIndicator(runtime.platform.document, '🟡 正在准备游戏', 'block');
    runtime.session.send('login', runtime.state.network.玩家名称);
    return;
  }
  runtime.rules.notifications.显示通知.call(
    void 0,
    `成功连接服务器！欢迎，${runtime.state.network.玩家名称}`,
    '成功',
  );
  hideMenuAfterNetworkConnection(runtime);
  updateNetworkConnectionIndicator(runtime.platform.document, '🟢 已联机', 'block');
  runtime.session.send('login', runtime.state.network.玩家名称);
}

export function applyNetworkConnectionError(runtime, error) {
  const message = sessionRejectionMessage(runtime, error) ?? error.message;
  if (!sessionRejectionMessage(runtime, error) && runtime.session?.transport?.socket?.active === true) {
    showPendingNetworkConnection(runtime, '暂时无法连接服务器，正在自动重试；也可以取消后检查服务器地址。');
    updateNetworkConnectionIndicator(runtime.platform.document, '🟡 正在重新连接', 'block');
    return;
  }
  restoreFailedNetworkDialogConnection(runtime, new Error(message));
  runtime.rules.notifications.显示通知.call(void 0, `连接失败: ${message}`, '错误');
  updateNetworkConnectionIndicator(runtime.platform.document, '🔴 断开');
}

export function applyNetworkDisconnected(runtime, reason) {
  if (runtime.session?.birthRetryPending === true) {
    retainRetryingNetworkDialogConnection(runtime);
    runtime.rules.notifications.显示通知.call(void 0, '正在重新建立开局，请稍候…', '信息');
    updateNetworkConnectionIndicator(runtime.platform.document, '🟡 正在重新建立开局', 'block');
    return;
  }
  const message = sessionRejectionMessage(runtime);
  if (!message && runtime.session?.transport?.socket?.active === true) {
    showPendingNetworkConnection(
      runtime,
      `连接暂时中断${reason === 'ping timeout' ? '（响应超时）' : ''}，正在自动重连，请稍候…`,
    );
    updateNetworkConnectionIndicator(runtime.platform.document, '🟡 正在重新连接', 'block');
    return;
  }
  restoreFailedNetworkDialogConnection(
    runtime,
    new Error(message ?? '连接中断，服务器尚未确认开局，请重试。'),
  );
  runtime.rules.notifications.显示通知.call(
    void 0,
    message ? `连接失败: ${message}` : '与服务器断开连接',
    '警告',
  );
  updateNetworkConnectionIndicator(runtime.platform.document, '🔴 断开');
}
