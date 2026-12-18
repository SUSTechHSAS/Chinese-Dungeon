import {
  addChat,
  CHAT_MAX_LENGTH,
  escapePartyText,
  partyActions,
  sanitizeChat,
} from '../features/network/party.js';
import { validateServerMessage } from '../features/network/server-messages.js';
import {
  applyOnlinePlayerSnapshot,
  applyRemotePing,
  getPartyState,
  resetPartyPresence,
} from './remote-player-presence.js';
import { showConfirmationDialogWithRuntime } from './confirmation.js';
import { getLocalActor } from './actor-directory.js';
import { answerHostFloorRequest } from './floor-hosting.js';
import { installWorldFeedback } from './world-feedback.js';
import {
  isNetworkPartyTradeRuntime,
  offerNetworkPartyTradeItem,
  openNetworkPartyTrade,
} from './network-party-trade.js';
import { acquireNetworkModalInput } from './network-modal-input.js';
import { hasNativePlayerAuthority, isNativePlayerInputBlocked } from './network-player-lifecycle.js';
import { restoreGameSurfaceFocus } from '../ui/input/game-focus.js';

const emoteText = { wave: '挥手', thanks: '谢谢', follow: '跟我来', wait: '等一下' };

/**
 * Online party messages (protocol v2 only). Listeners are added when the server enables v2, so a
 * v1 session subscribes to exactly the v1535 events.
 */
const partyRuntimes = new WeakSet();

export function installPartyNetwork(runtime) {
  if (!runtime.events?.on || partyRuntimes.has(runtime)) return;
  partyRuntimes.add(runtime);
  runtime.events.on('protocol:reset', () => resetPartyPresence(runtime));
  let installed = false;
  runtime.events.on('protocol:enabled', () => {
    if (installed) return;
    installed = true;
    const on = (event, handler) =>
      runtime.session.on(
        event,
        (data) => {
          const problem = runtime.session.validatesServerMessages ? null : validateServerMessage(event, data);
          if (problem) {
            runtime.platform.console?.warn?.(`已忽略服务器消息: ${problem}`, data);
            return;
          }
          handler(data);
        },
        { protocol: 2 },
      );
    installPartyInput(runtime);
    installWorldFeedback(runtime, on);
    on('ping', (data) => applyRemotePing(runtime, data));
    // Names, item names and chat come from other players; the log, notification and confirm views
    // render HTML, so that text is escaped here.
    const name = (data) => escapePartyText(data.名称 ?? '队友');
    on('emote', (data) =>
      runtime.rules.notifications.显示通知.call(
        void 0,
        `${name(data)}：${escapePartyText(emoteText[data.emote] ?? data.emote)}`,
        '信息',
      ),
    );
    on('tradeRequest', (data) => {
      if (data.type === 'trade') {
        openNetworkPartyTrade(runtime, data);
        return;
      }
      showConfirmationDialogWithRuntime(
        runtime,
        `${name(data)} 想和你交换：${(data.物品 ?? []).map(escapePartyText).join('、') || '物品'}。接受吗？`,
        () => sendPartyAction(runtime, 'tradeRespond', data.offerId, true),
      );
    });
    on('requestHostFloor', (data) => answerHostFloorRequest(runtime, data));
    // Who is in the room, without touching the world (worldUpdate would also replace the monsters).
    on('roster', (data) => {
      applyOnlinePlayerSnapshot(runtime, data);
      runtime.rules.renderer.绘制.call(void 0);
    });
    on('chat', (data) => {
      const text = sanitizeChat(data.text);
      if (!text) return;
      const party = getPartyState(runtime);
      party.chats = addChat(party.chats, data, runtime.platform.now());
      runtime.rules.notifications.添加日志.call(void 0, `${name(data)}：${escapePartyText(text)}`, '信息');
    });
  });
}

/** Send one party action (ping, emote, tradeOffer, tradeRespond); false when invalid or offline. */
export function sendPartyAction(runtime, kind, ...args) {
  if (runtime.session?.protocol?.enabled !== true) return false;
  const build = partyActions[kind];
  const action = build ? build(...args) : null;
  if (!action) return false;
  return runtime.session.send('playerAction', action) !== false;
}

/**
 * Offer an inventory item to the nearest teammate (Alt+right-click in the inventory). The server
 * forwards the offer as tradeRequest and decides the exchange. Returns false when there is no
 * protocol v2 session, so the click keeps its usual meaning.
 */
export function offerItemToNearestTeammate(runtime, item) {
  if (runtime.session?.protocol?.enabled !== true || !item?.唯一标识) return false;
  const self = getLocalActor(runtime).position;
  const teammates = (runtime.state.network.其他玩家列表 ?? []).filter((player) => 'movedAt' in player);
  const notify = (text, type) => runtime.rules.notifications.显示通知.call(void 0, text, type);
  if (teammates.length === 0) {
    notify('附近没有队友可以交易。', '警告');
    return true;
  }
  const distance = (player) => Math.abs(player.x - self.x) + Math.abs(player.y - self.y);
  const target = teammates.reduce((best, player) => (distance(player) < distance(best) ? player : best));
  if (isNetworkPartyTradeRuntime(runtime)) {
    if (!offerNetworkPartyTradeItem(runtime, target.id, item))
      notify('现在无法发起交易，请检查联机状态和自己的背包。', '警告');
    return true;
  }
  showConfirmationDialogWithRuntime(
    runtime,
    `把 ${escapePartyText(item.名称)} 交给 ${escapePartyText(target.名称 || '冒险者')}？`,
    () => {
      if (sendPartyAction(runtime, 'tradeOffer', target.id, [item.唯一标识.toString()]))
        notify(`已向 ${escapePartyText(target.名称 || '冒险者')} 发出交易请求。`, '信息');
    },
  );
  return true;
}

const emoteKeys = { 1: 'wave', 2: 'thanks', 3: 'follow', 4: 'wait' };

/**
 * Alt+click pings a map cell (Alt+Shift+click: danger; Alt+right-click: help, with Shift: loot);
 * Alt+1..4 send the quick emotes. Alt chords
 * never run single-key game actions, and these capture-phase listeners stop the click from also
 * moving the player.
 */
function installPartyInput(runtime) {
  installChatInput(runtime);
  const canvas = runtime.view.canvas;
  const cellAt = (event) => {
    const rect = canvas.getBoundingClientRect();
    const size = runtime.state.game.单元格大小;
    return [
      Math.floor(runtime.state.render.当前相机X + (event.clientX - rect.left) / size),
      Math.floor(runtime.state.render.当前相机Y + (event.clientY - rect.top) / size),
    ];
  };
  // Alt+click: look (Shift: danger). Alt+right-click: help (Shift: loot).
  for (const [type, kinds] of [
    ['click', ['look', 'danger']],
    ['contextmenu', ['help', 'loot']],
  ])
    runtime.dom.on(
      canvas,
      type,
      (event) => {
        if (!event.altKey || runtime.session?.protocol?.enabled !== true) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        sendPartyAction(runtime, 'ping', ...cellAt(event), kinds[event.shiftKey ? 1 : 0]);
      },
      { capture: true },
    );
  runtime.dom.on(runtime.platform.document, 'keydown', (event) => {
    if (!event.altKey || event.ctrlKey || event.metaKey || runtime.session?.protocol?.enabled !== true)
      return;
    const emote = emoteKeys[event.key];
    if (!emote) return;
    event.preventDefault();
    sendPartyAction(runtime, 'emote', emote);
  });
}

/**
 * Enter during play opens a one-line chat box; Enter sends, Escape or leaving the box closes it.
 * The box is a textarea, which the game keyboard handler already leaves alone, and its own keys
 * stop at the box so Escape does not also open the in-game menu.
 */
function installChatInput(runtime) {
  const document = runtime.platform.document;
  let active = null;
  const close = (entry = active) => {
    if (!entry || active !== entry) return;
    // Removal can synchronously blur or open another view. Retire this exact box first;
    // its later blur/keydown cannot close, send from or focus over the newer input owner.
    active = null;
    try {
      entry.box.remove();
      if (entry.input?.canFocus()) restoreGameSurfaceFocus(document, entry.box);
    } finally {
      entry.input?.release();
    }
  };
  runtime.events.on('protocol:reset', () => close());
  runtime.onDispose?.(() => close());
  const open = (native) => {
    const entry = { box: document.createElement('textarea'), input: null };
    active = entry;
    let input = null;
    try {
      input = acquireNetworkModalInput(runtime);
      if (active !== entry || (native && !input)) {
        input?.release();
        if (active === entry) close(entry);
        return;
      }
      entry.input = input;
      const box = entry.box;
      box.id = '队伍聊天输入';
      box.rows = 1;
      box.maxLength = CHAT_MAX_LENGTH;
      box.placeholder = '队伍聊天（回车发送，Esc 取消）';
      box.setAttribute('aria-label', '队伍聊天');
      Object.assign(box.style, {
        position: 'fixed',
        left: '50%',
        bottom: '12%',
        transform: 'translateX(-50%)',
        width: 'min(480px, 90vw)',
        padding: '6px 10px',
        font: '16px sans-serif',
        color: '#fff',
        background: 'rgba(0, 0, 0, 0.8)',
        border: '1px solid #00AAFF',
        borderRadius: '4px',
        resize: 'none',
        zIndex: '10000',
      });
      runtime.dom.on(box, 'keydown', (event) => {
        event.stopPropagation();
        if (active !== entry) return;
        if (input && (!input.current() || !input.canFocus())) {
          close(entry);
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          close(entry);
        } else if (event.key === 'Enter' && !event.isComposing) {
          event.preventDefault();
          sendPartyAction(runtime, 'chat', box.value);
          close(entry);
        }
      });
      runtime.dom.on(box, 'blur', () => close(entry));
      document.body.appendChild(box);
      if (active !== entry || (input && !input.canFocus())) {
        close(entry);
        return;
      }
      box.focus();
    } catch (error) {
      if (active === entry) close(entry);
      else input?.release();
      throw error;
    }
  };
  runtime.dom.on(document, 'keydown', (event) => {
    if (
      event.key !== 'Enter' ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      active ||
      runtime.session?.protocol?.enabled !== true
    )
      return;
    if (runtime.state.game.游戏状态 !== '游戏中') return;
    const activeTag = document.activeElement?.tagName?.toLowerCase();
    if (activeTag === 'textarea' || activeTag === 'input' || activeTag === 'select') return;
    const native = hasNativePlayerAuthority(runtime);
    if (
      native &&
      (isNativePlayerInputBlocked(runtime) ||
        event.target?.closest?.('[role="dialog"], [aria-modal="true"]') ||
        document.activeElement?.closest?.('[role="dialog"], [aria-modal="true"]'))
    )
      return;
    event.preventDefault();
    open(native);
  });
}
