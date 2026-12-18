import {
  applyRemotePlayerMovement,
  selectRemotePlayers,
} from '../features/network/remote-player-presence.js';
import { addPing, mergeRemotePlayers, moveRemotePlayer } from '../features/network/party.js';
import { renderPartyPanel } from '../ui/party-panel.js';
import { getLocalActor } from './actor-directory.js';
import { showTeammateFeedback } from './world-feedback.js';
import { markLocalIlluminationStale } from './lighting.js';
import { beginNetworkPartyTrade, isNetworkPartyTradeRuntime } from './network-party-trade.js';
import { movementInputPosition } from '../features/rendering/movement-animation.js';

// Party presentation (gliding, health, pings) is a protocol v2 feature; a v1 server keeps the
// v1535 roster handling exactly.
const partyEnabled = (runtime) => runtime.session?.protocol?.enabled === true;
const now = (runtime) => runtime.platform.now();

export function applyOnlinePlayerSnapshot(runtime, data) {
  const network = runtime.state.network;
  const roster = selectRemotePlayers(data.在线玩家, () => runtime.state.network.本地玩家ID);
  if (!partyEnabled(runtime)) {
    network.其他玩家列表 = roster;
    return;
  }
  showTeammateFeedback(runtime, network.其他玩家列表, roster);
  network.其他玩家列表 = mergeRemotePlayers(network.其他玩家列表, roster, now(runtime));
  refreshPartyPanel(runtime);
}

/** Our own confirmed position changed: the panel's distances follow (protocol v2 only). */
export function refreshPartyPanelAfterSelfUpdate(runtime, data) {
  if (partyEnabled(runtime) && data?.位置) refreshPartyPanel(runtime);
}

function refreshPartyPanel(runtime) {
  markLocalIlluminationStale(runtime);
  renderPartyPanel(
    runtime.platform.document,
    runtime.state.network.其他玩家列表,
    getLocalActor(runtime).position,
    (id) => walkToTeammate(runtime, id),
    isNetworkPartyTradeRuntime(runtime) ? (id) => beginNetworkPartyTrade(runtime, id) : null,
  );
  // The minimap shows teammates; redraw it when they move.
  scheduleMinimapRedraw(runtime);
}

/**
 * Walk next to a teammate by the same path search and auto-move a map click uses (so online each
 * step is an ordinary move the server checks). Returns the number of steps queued, 0 when the
 * teammate is out of the path search's reach.
 */
export function walkToTeammate(runtime, id) {
  const mate = (runtime.state.network.其他玩家列表 ?? []).find((player) => String(player.id) === String(id));
  if (!mate) return 0;
  const actor = getLocalActor(runtime);
  const origin = movementInputPosition(actor);
  const findPath = runtime.rules.pathfinding.广度优先搜索路径;
  const path = findPath.call(
    void 0,
    origin.x,
    origin.y,
    mate.x,
    mate.y,
    50,
    true,
    false,
    false,
    true,
  );
  // The path starts on our cell and ends on the teammate's: stop beside them.
  const steps = (path ?? []).slice(1, -1);
  if (steps.length === 0) {
    const adjacent = Math.max(Math.abs(mate.x - origin.x), Math.abs(mate.y - origin.y)) <= 1;
    if (!adjacent) runtime.rules.notifications.显示通知.call(void 0, '走不到这名队友身边', '警告');
    return 0;
  }
  runtime.state.game.moveQueue = steps;
  runtime.rules.automove.startAutoMove.call(void 0);
  return steps.length;
}

export function applyLocalRemotePlayerMovement(runtime, data) {
  if (partyEnabled(runtime)) {
    runtime.state.network.其他玩家列表 = moveRemotePlayer(
      runtime.state.network.其他玩家列表 ?? [],
      data,
      now(runtime),
    );
    refreshPartyPanel(runtime);
    return;
  }
  applyRemotePlayerMovement(
    {
      get players() {
        return runtime.state.network.其他玩家列表;
      },
    },
    data,
  );
}

/** Pings live on the runtime's party state, not in the saved game. */
export function getPartyState(runtime) {
  runtime.party ??= { pings: [] };
  return runtime.party;
}

/** Connection-local markers and teammate bodies may not leak into the next room. */
export function resetPartyPresence(runtime) {
  runtime.state.network.其他玩家列表 = [];
  markLocalIlluminationStale(runtime);
  if (runtime.party) {
    runtime.party.pings = [];
    runtime.party.chats = [];
  }
  try {
    runtime.platform.document?.getElementById?.('队伍面板')?.remove();
  } finally {
    if (['游戏中', '编辑器游玩', '图鉴', '死亡界面'].includes(runtime.state.game.游戏状态))
      runtime.rules.renderer?.绘制?.call(void 0);
  }
}

export function applyRemotePing(runtime, data) {
  const party = getPartyState(runtime);
  party.pings = addPing(party.pings, data, now(runtime));
  scheduleMinimapRedraw(runtime);
}

const minimapRedraws = new WeakSet();

/** Teammate moves arrive many times a second; the minimap is redrawn at most once per frame. */
function scheduleMinimapRedraw(runtime) {
  if (minimapRedraws.has(runtime)) return;
  const requestFrame = runtime.platform.window?.requestAnimationFrame;
  if (typeof requestFrame !== 'function') return;
  minimapRedraws.add(runtime);
  requestFrame.call(runtime.platform.window, () => {
    minimapRedraws.delete(runtime);
    if (runtime.state.game.游戏状态 === '游戏中') runtime.rules.minimap?.绘制小地图?.call(void 0);
  });
}
