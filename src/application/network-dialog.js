import { hideMenuAfterNetworkConnection } from './network-game-initialization.js';
import {
  executeMultiplayerConnection,
  normalizeNetworkPlayerCreation,
} from '../features/network/multiplayer-dialog.js';
import { loadMultiplayerClient } from '../features/network/client-loader.js';
import { isGameSetup, normalizeProfession } from '../features/network/game-setup.js';
import { updateNetworkConnectionIndicator } from '../ui/network-connection-status.js';
import {
  buildNetworkDialog,
  closeNetworkDialog,
  createNetworkDialogElementPorts,
  getNetworkDialogButtonElement,
  openNetworkDialog,
  readNetworkDialogInputs,
  setNetworkDialogConnecting,
  showNetworkDialogError,
  showNetworkDialogStatus,
} from '../ui/network-dialog.js';

const portsByRuntime = new WeakMap();
const creationChoicesByRuntime = new WeakMap();
const receiptListenersByRuntime = new WeakSet();
const generatorNames = Object.freeze({ default: '经典地牢', cave: '洞穴', maze: '迷宫' });

function choiceState(runtime) {
  let state = creationChoicesByRuntime.get(runtime);
  if (!state) {
    state = {
      selection: null,
      pending: null,
      failedAttempt: null,
      dialogEpoch: 0,
      receiptSignature: null,
      receiptMessage: null,
    };
    creationChoicesByRuntime.set(runtime, state);
  }
  return state;
}

function connectionSocket(runtime) {
  return runtime.session?.transport
    ? (runtime.session.transport.socket ?? null)
    : (runtime.state.network?.socket ?? null);
}

function currentAttempt(runtime, attempt) {
  return (
    attempt.session === runtime.session && (attempt.starting || attempt.socket === connectionSocket(runtime))
  );
}

function hasPendingConnection(runtime) {
  const attempt = creationChoicesByRuntime.get(runtime)?.pending;
  return Boolean(attempt && currentAttempt(runtime, attempt));
}

export function showPendingNetworkConnection(runtime, message) {
  if (!hasPendingConnection(runtime)) return false;
  setNetworkDialogConnecting(runtime.platform.document, true);
  showNetworkDialogError(runtime.platform.document, '');
  showNetworkDialogStatus(runtime.platform.document, message);
  return true;
}

export function updateNetworkStartupProgress(runtime, data) {
  const messages = {
    'preparing-room': '服务器正在准备房间地图，首次生成可能需要几秒，请稍候…',
    joining: '地图已就绪，正在创建角色并同步游戏状态…',
    restoring: '正在恢复角色并同步游戏状态…',
    'choosing-profession': '请选择你的初始职业…',
  };
  if (messages[data?.phase]) {
    showPendingNetworkConnection(runtime, messages[data.phase]);
    if (runtime.session?.ready === false) {
      const labels = {
        'preparing-room': '正在准备地图',
        joining: '正在同步角色',
        restoring: '正在恢复角色',
        'choosing-profession': '等待选择职业',
      };
      updateNetworkConnectionIndicator(runtime.platform.document, '🟡 ' + labels[data.phase], 'block');
    }
  }
}

function reopenAttemptDialog(runtime, state, attempt, kind) {
  const owner = { attempt, kind, dialogEpoch: null, mask: null, window: null };
  state.failedAttempt = owner;
  const document = runtime.platform.document,
    open = runtime.rules.multiplayer?.打开联机设置窗口;
  if (!document.getElementById('联机设置窗口') || typeof open !== 'function') return;
  open.call(void 0);
  if (state.failedAttempt !== owner || !currentAttempt(runtime, attempt)) return;
  owner.dialogEpoch = state.dialogEpoch;
  owner.mask = document.getElementById('联机设置遮罩');
  owner.window = document.getElementById('联机设置窗口');
}

/** An explicitly scheduled birth retry retains this draft; it is not a final refusal. */
export function retainRetryingNetworkDialogConnection(runtime) {
  const state = creationChoicesByRuntime.get(runtime),
    previous = state?.failedAttempt,
    attempt = state?.pending ?? previous?.attempt;
  if (runtime.session?.birthRetryPending !== true || !attempt || !currentAttempt(runtime, attempt))
    return false;
  // A transport outage can precede the later explicit INVALID_SESSION rejection. Recover
  // only its same-connection draft, never a draft superseded by a new manual connection.
  state.pending = attempt;
  attempt.status = 'retrying';
  setNetworkDialogConnecting(runtime.platform.document, true);
  showNetworkDialogError(runtime.platform.document, '');
  showNetworkDialogStatus(runtime.platform.document, '正在重新建立开局，请稍候…');
  // A second notification must not reclaim a dialog the player has since opened manually.
  if (previous?.attempt === attempt) previous.kind = 'retry';
  else reopenAttemptDialog(runtime, state, attempt, 'retry');
  return true;
}

/** Only a successfully installed server receipt describes the actual room and character. */
export function watchNetworkGameSetupReceipts(runtime) {
  if (!runtime.events?.on || receiptListenersByRuntime.has(runtime)) return;
  receiptListenersByRuntime.add(runtime);
  runtime.events.on('session:birth-retry', () => retainRetryingNetworkDialogConnection(runtime));
  runtime.events.on('network:game-setup', ({ gameSetup, customMap, profession, activeGenerator } = {}) => {
    const state = choiceState(runtime);
    let actualProfession;
    try {
      actualProfession = normalizeProfession(profession);
    } catch {
      return;
    }
    if (gameSetup === null || gameSetup === undefined) {
      if (
        completeNetworkDialogConnection(runtime, { profession: actualProfession, gameSetup: null }) === false
      )
        return;
      state.receiptSignature = null;
      state.receiptMessage = customMap
        ? `自制地图：${customMap.title} · 职业 ${actualProfession ?? '未选择'} · 使用作者地图与规则`
        : '服务器未提供开局配置回执；不会将表单选择当作已采纳的房间规则。';
      showNetworkDialogStatus(runtime.platform.document, state.receiptMessage);
      return;
    }
    if (!isGameSetup(gameSetup)) return;
    if (completeNetworkDialogConnection(runtime, { profession: actualProfession, gameSetup }) === false)
      return;
    const currentGenerator =
      typeof activeGenerator === 'string' && Object.hasOwn(generatorNames, activeGenerator)
        ? activeGenerator
        : null;
    const signature = JSON.stringify([actualProfession, gameSetup, currentGenerator]);
    const message =
      `职业 ${actualProfession ?? '未选择'} · 开局规则：${generatorNames[gameSetup.generator]}` +
      ` / ${gameSetup.difficulty} · 服务器种子 ${gameSetup.seed ?? '未提供'}` +
      (gameSetup.dailyChallenge ? '（每日挑战）' : '') +
      (currentGenerator !== null && currentGenerator !== gameSetup.generator
        ? ` · 当前楼层：${generatorNames[currentGenerator]}`
        : '');
    state.receiptMessage = message;
    showNetworkDialogStatus(runtime.platform.document, message);
    if (state.receiptSignature === signature) return;
    state.receiptSignature = signature;
    runtime.rules.notifications.显示通知.call(void 0, message, '信息');
  });
}

export function completeNetworkDialogConnection(runtime, receipt = undefined) {
  const state = creationChoicesByRuntime.get(runtime);
  if (!state || (!state.pending && receipt === undefined)) return false;
  const attempt = state.pending;
  if (attempt && !currentAttempt(runtime, attempt)) return false;
  const selection = receipt === undefined ? attempt.selection : normalizeNetworkPlayerCreation(receipt),
    owner = state.failedAttempt,
    document = runtime.platform.document;
  // GameSession fences receipt generations. The UI additionally owns only the same socket,
  // attempt and opening: a later manual opening must never be closed by this recovery.
  const closeRecoveredDialog =
    owner &&
    currentAttempt(runtime, owner.attempt) &&
    (!attempt || owner.attempt === attempt) &&
    owner.dialogEpoch === state.dialogEpoch &&
    owner.mask === document.getElementById('联机设置遮罩') &&
    owner.window === document.getElementById('联机设置窗口');
  const closePendingDialog =
    attempt &&
    attempt.dialogEpoch === state.dialogEpoch &&
    attempt.window === document.getElementById('联机设置窗口');
  if (attempt) attempt.status = 'connected';
  state.selection = selection;
  state.pending = null;
  state.failedAttempt = null;
  setNetworkDialogConnecting(document, false);
  showNetworkDialogError(document, '');
  if (attempt || owner) {
    updateNetworkConnectionIndicator(document, '🟢 已联机', 'block');
    hideMenuAfterNetworkConnection(runtime);
    runtime.rules.notifications.显示通知.call(undefined, '角色与地图已就绪，已进入联机游戏。', '成功');
  }
  if (closeRecoveredDialog || closePendingDialog) runtime.rules.multiplayer?.关闭联机设置窗口?.call(void 0);
  return true;
}

/** A refused handshake keeps the user's editable draft, but not a new saved selection. */
export function restoreFailedNetworkDialogConnection(runtime, error) {
  const state = creationChoicesByRuntime.get(runtime);
  const attempt = state?.pending;
  if (!attempt || !currentAttempt(runtime, attempt)) return;
  attempt.status = 'failed';
  state.selection = attempt.previousSelection;
  state.pending = null;
  setNetworkDialogConnecting(runtime.platform.document, false);
  showNetworkDialogError(runtime.platform.document, `连接失败: ${error?.message ?? '服务器拒绝连接'}`);
  showNetworkDialogStatus(
    runtime.platform.document,
    state.receiptMessage ?? '本次开局未完成，请检查连接后重试。',
  );
  reopenAttemptDialog(runtime, state, attempt, 'failed');
}

function createPorts(runtime) {
  return {
    ...createNetworkDialogElementPorts(() => runtime.platform.document),
    keepDialogUntilReady: true,
    getPlayerName: () => runtime.state.network.玩家名称,
    getServerUrl: () => runtime.platform.localStorage.getItem('ChineseDungeon_ServerUrl'),
    getDefaultServerUrl: () => {
      const host = runtime.platform.window?.location?.hostname || 'localhost';
      const port = runtime.platform.optionalGlobal?.('ChineseDungeonOffline')?.gamePort ?? 3000;
      return `http://${host}:${port}`;
    },
    getPlayerCreation: () => choiceState(runtime).selection,
    getConfirmedRoomMessage: () => choiceState(runtime).receiptMessage,
    isConnecting: () => hasPendingConnection(runtime),
    requestAnimationFrame: (callback) => runtime.platform.requestAnimationFrame.call(void 0, callback),
    schedule: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
    notify: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
    reportFormError: (message) => showNetworkDialogError(runtime.platform.document, message),
    setPlayerName: (name) => {
      runtime.state.network.玩家名称 = name;
    },
    storePlayerName: (name) => runtime.platform.localStorage.setItem('ChineseDungeon_PlayerName', name),
    storeServerUrl: (url) => runtime.platform.localStorage.setItem('ChineseDungeon_ServerUrl', url),
    connect: (url, selection = undefined) => {
      if (hasPendingConnection(runtime)) return false;
      const state = choiceState(runtime);
      const pending = {
        selection: selection ?? null,
        previousSelection: state.selection,
        status: 'pending',
        session: runtime.session,
        socket: null,
        starting: true,
        dialogEpoch: state.dialogEpoch,
        window: runtime.platform.document.getElementById('联机设置窗口'),
      };
      state.failedAttempt = null;
      state.pending = pending;
      setNetworkDialogConnecting(runtime.platform.document, true);
      showNetworkDialogStatus(runtime.platform.document, '正在连接服务器，请稍候…');
      let accepted;
      try {
        accepted =
          (selection === undefined
            ? runtime.rules.multiplayer.初始化Socket连接.call(void 0, url)
            : runtime.rules.multiplayer.初始化Socket连接.call(void 0, url, selection)) === true;
      } catch (error) {
        if (state.pending === pending) {
          state.selection = pending.previousSelection;
          state.pending = null;
          setNetworkDialogConnecting(runtime.platform.document, false);
        }
        throw error;
      } finally {
        pending.socket = connectionSocket(runtime);
        pending.starting = false;
      }
      if (!accepted || pending.status === 'failed') {
        if (state.pending === pending) {
          state.selection = pending.previousSelection;
          state.pending = null;
          setNetworkDialogConnecting(runtime.platform.document, false);
        }
        return false;
      }
      return true;
    },
    buildDialog: () => runtime.rules.multiplayer.构建联机设置窗口.call(void 0),
    closeDialog: () => runtime.rules.multiplayer.关闭联机设置窗口.call(void 0),
    openDialog: () => runtime.rules.multiplayer.打开联机设置窗口.call(void 0),
  };
}

function getPorts(runtime) {
  watchNetworkGameSetupReceipts(runtime);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function buildNetworkDialogForRuntime(runtime) {
  return buildNetworkDialog(getPorts(runtime));
}

export function openNetworkDialogForRuntime(runtime) {
  choiceState(runtime).dialogEpoch++;
  return openNetworkDialog(getPorts(runtime));
}

export function closeNetworkDialogForRuntime(runtime) {
  const state = choiceState(runtime);
  if (state.pending) {
    state.selection = state.pending.previousSelection;
    state.pending = null;
    state.failedAttempt = null;
    runtime.session?.disconnect?.();
    setNetworkDialogConnecting(runtime.platform.document, false);
    showNetworkDialogStatus(runtime.platform.document, '已取消连接。');
  }
  state.dialogEpoch++;
  return closeNetworkDialog(getPorts(runtime));
}

export function executeMultiplayerConnectionForRuntime(runtime) {
  return executeMultiplayerConnection(readNetworkDialogInputs(runtime.platform.document), getPorts(runtime));
}

export function bindMultiplayerClientLoaderWithRuntime(runtime) {
  const button = getNetworkDialogButtonElement(runtime.platform.document);
  return runtime.dom.on(button, 'click', () => loadMultiplayerClientForRuntime(runtime));
}

export function loadMultiplayerClientForRuntime(runtime) {
  return loadMultiplayerClient(getPorts(runtime));
}
