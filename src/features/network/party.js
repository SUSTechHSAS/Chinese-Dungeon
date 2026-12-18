/**
 * Client-side party presentation for online play: smooth movement of other players between server
 * updates, their health and downed state, map pings, and the social actions a client may originate
 * (ping, trade offer/response, emote). Combat and reviving stay server-decided through the existing
 * `interact` action (docs/protocol.md). Everything here is pure; callers pass the clock.
 */
export const PING_KINDS = Object.freeze(['look', 'help', 'danger', 'loot']);
export const EMOTES = Object.freeze(['wave', 'thanks', 'follow', 'wait']);
export const CHAT_MAX_LENGTH = 120;

import { MAX_TRADE_ITEMS } from './trade-state.js';

import {
  CHAT_BUBBLE_MS,
  PING_LIFETIME_MS,
  REMOTE_MOVE_MS,
  healthShare,
  visualPosition,
} from '../../rendering/party-view.js';

export { CHAT_BUBBLE_MS, PING_LIFETIME_MS, REMOTE_MOVE_MS, healthShare, visualPosition };

const isFiniteNumber = (value) => Number.isFinite(value);
const FRAME_MS = 1000 / 60;

/**
 * Text another player chose (names, chat, item names) for the log, notification and confirm
 * views, which render their message as HTML because game messages carry markup.
 */
export function escapePartyText(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character],
  );
}

/** One line of chat: control characters become spaces, runs of space collapse, at most 120 characters. */
export function sanitizeChat(text) {
  if (typeof text !== 'string') return '';
  const line = text
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(line).slice(0, CHAT_MAX_LENGTH).join('');
}

/** Add a chat line (from the server) and drop expired ones; at most `limit`, newest kept. */
export function addChat(chats, message, now, limit = 8) {
  const text = sanitizeChat(message?.text);
  if (!text) return liveChats(chats, now);
  return [
    ...liveChats(chats, now),
    { id: message.id ?? null, 名称: typeof message.名称 === 'string' ? message.名称 : null, text, at: now },
  ].slice(-limit);
}

export function liveChats(chats, now) {
  return (chats ?? []).filter((chat) => now - chat.at < CHAT_BUBBLE_MS);
}

/**
 * Merge a server roster into the previous one. Each player keeps a visual position that glides
 * from where it was drawn to its new cell over REMOTE_MOVE_MS, so frequent small updates (held
 * movement, tens of ms apart) look continuous instead of jumping. Long jumps (teleports, floor
 * changes) snap.
 */
export function mergeRemotePlayers(previous, records, now) {
  const byId = new Map((previous ?? []).map((player) => [player.id, player]));
  return (records ?? []).map((record) => {
    const old = byId.get(record.id);
    // Another teammate's update must not restart this player's current glide.
    if (old && old.x === record.x && old.y === record.y)
      return {
        ...record,
        fromX: old.fromX,
        fromY: old.fromY,
        movedAt: old.movedAt,
        glideMs: old.glideMs,
        stepMs: old.stepMs,
        easeMs: old.easeMs,
      };
    const from = old ? visualPosition(old, now) : { x: record.x, y: record.y };
    const jump = Math.abs(from.x - record.x) + Math.abs(from.y - record.y);
    // Up to six cells is walking (held movement can arrive bunched); further is a teleport and snaps.
    const glide = old && jump > 0 && jump <= 6;
    // Chained updates (the previous glide still running): glide linearly at the pace updates have
    // been arriving, so a held key looks like steady walking. The pace is a smoothed step interval,
    // never shorter than a frame, and the glide covers the remaining distance at that pace: when
    // updates arrive bunched (a busy machine or network), the player catches up at walking speed
    // instead of jumping cells within one frame.
    const sinceLast = old ? now - old.movedAt : Infinity;
    const chained = glide && sinceLast < (old.glideMs ?? old.easeMs ?? REMOTE_MOVE_MS) * 2;
    const next = {
      ...record,
      fromX: glide ? from.x : record.x,
      fromY: glide ? from.y : record.y,
      movedAt: glide ? now : -Infinity,
    };
    delete next.glideMs;
    delete next.stepMs;
    delete next.easeMs;
    if (chained) {
      const sample = Math.min(REMOTE_MOVE_MS, sinceLast);
      next.stepMs = Math.max(FRAME_MS, old.stepMs === undefined ? sample : old.stepMs * 0.7 + sample * 0.3);
      next.glideMs = Math.min(REMOTE_MOVE_MS * jump, next.stepMs * jump);
    } else if (glide && jump * 2 * FRAME_MS > REMOTE_MOVE_MS) {
      // An eased glide starts at twice its average speed; keep that start within a cell per frame.
      next.easeMs = jump * 2 * FRAME_MS;
    }
    return next;
  });
}

/** Apply one `playerMoved` event to a roster, gliding like a snapshot would. */
export function moveRemotePlayer(players, data, now) {
  const index = players.findIndex((player) => player.id === data.id);
  if (index < 0) return [...players, ...mergeRemotePlayers([], [data], now)];
  const next = players.slice();
  next[index] = mergeRemotePlayers([players[index]], [{ ...players[index], x: data.x, y: data.y }], now)[0];
  return next;
}

/** Add a ping (from the server) and drop expired ones; at most `limit`, newest kept. */
export function addPing(pings, ping, now, limit = 12) {
  if (!ping || !isFiniteNumber(ping.x) || !isFiniteNumber(ping.y)) return livePings(pings, now);
  const kind = PING_KINDS.includes(ping.kind) ? ping.kind : 'look';
  return [...livePings(pings, now), { id: ping.id ?? null, x: ping.x, y: ping.y, kind, at: now }].slice(
    -limit,
  );
}

export function livePings(pings, now) {
  return (pings ?? []).filter((ping) => now - ping.at < PING_LIFETIME_MS);
}

/** Social actions a client may send; each returns a playerAction or null when invalid. */
export const partyActions = {
  ping(x, y, kind = 'look') {
    if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
    return { type: 'ping', x, y, kind: PING_KINDS.includes(kind) ? kind : 'look' };
  },
  emote(emote) {
    return EMOTES.includes(emote) ? { type: 'emote', emote } : null;
  },
  tradeOffer(targetId, itemIds, offerId, offerRevision) {
    if (offerId === undefined && offerRevision === undefined) {
      if (targetId == null || !Array.isArray(itemIds) || itemIds.length === 0) return null;
      return { type: 'tradeOffer', targetId, itemIds: itemIds.map(String) };
    }
    if (
      typeof targetId !== 'string' ||
      !targetId ||
      targetId.length > 256 ||
      typeof offerId !== 'string' ||
      !offerId ||
      offerId.length > 256 ||
      !Number.isSafeInteger(offerRevision) ||
      offerRevision < 1 ||
      !Array.isArray(itemIds) ||
      itemIds.length > MAX_TRADE_ITEMS ||
      !itemIds.every(
        (id) => typeof id === 'string' && id.length <= 256 && id.startsWith('Symbol(') && id.endsWith(')'),
      ) ||
      new Set(itemIds).size !== itemIds.length
    )
      return null;
    return { type: 'tradeOffer', targetId, itemIds: itemIds.slice(), offerId, offerRevision };
  },
  chat(text) {
    const line = sanitizeChat(text);
    return line ? { type: 'chat', text: line } : null;
  },
  tradeRespond(offerId, accept, offerRevision) {
    if (offerRevision !== undefined) {
      if (
        typeof offerId !== 'string' ||
        !offerId ||
        offerId.length > 256 ||
        typeof accept !== 'boolean' ||
        !Number.isSafeInteger(offerRevision) ||
        offerRevision < 1
      )
        return null;
      return { type: 'tradeRespond', offerId, accept, offerRevision };
    }
    if (offerId == null) return null;
    return { type: 'tradeRespond', offerId, accept: accept === true };
  },
};
