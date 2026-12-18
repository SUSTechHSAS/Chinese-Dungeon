import { CHAT_BUBBLE_MS, PING_LIFETIME_MS, healthShare, visualPosition } from './party-view.js';
import { isAdjacentRescuePosition } from '../features/network/rescue-target.js';
import { groupPartyMarkers, partyMarkerLabel } from '../features/network/map-party.js';

function visible(ports, position) {
  const check = ports.effects?.getIsCellVisible?.(ports.actor);
  return !check || Reflect.apply(check, undefined, [Math.round(position.x), Math.round(position.y)]);
}

export function drawDungeonRemotePlayers(ports) {
  let now;
  const players = ports.remotePlayers;
  if (!players.length) return;
  const markers = groupPartyMarkers(players, (player) => {
    if (!('movedAt' in player)) return player;
    now ??= ports.clock.now();
    return visualPosition(player, now);
  });
  const outside = [];
  for (const marker of markers) {
    const { player: p, position } = marker;
    if (!visible(ports, p) || !visible(ports, position)) continue;
    const party = 'movedAt' in p;
    if (!inView(ports, p.x, p.y)) {
      if (party) outside.push(marker);
      continue;
    }
    const downed = party && p.倒地;
    const 屏幕X = (position.x - ports.camera.x + 0.5) * ports.cellSize;
    const 屏幕Y = (position.y - ports.camera.y + 0.5) * ports.cellSize;

    // 检查是否在视口内
    if (Reflect.apply(ports.effects.getIsLit(ports.actor), undefined, [p.x, p.y])) {
      ports.ctx.fillStyle = downed ? '#666666' : '#00AAFF'; // 其他玩家用蓝色表示，倒地为灰色
      ports.ctx.beginPath();
      ports.ctx.arc(屏幕X, 屏幕Y, ports.cellSize / 3, 0, Math.PI * 2);
      ports.ctx.fill();
      ports.ctx.strokeStyle = downed ? '#ff4444' : '#ffffff';
      ports.ctx.lineWidth = 1;
      ports.ctx.stroke();

      // 绘制名字 (简略)
      ports.ctx.fillStyle = '#FFFFFF';
      ports.ctx.font = `${ports.cellSize * 0.3}px Arial`;
      ports.ctx.textAlign = 'center';
      const label = partyMarkerLabel(marker) || '冒险者';
      ports.ctx.fillText(label, 屏幕X, 屏幕Y - ports.cellSize / 2);

      // Teammate health bar and downed marker, when the server sends them.
      const share = party ? healthShare(p) : null;
      if (share !== null) {
        const width = ports.cellSize * 0.8;
        const left = 屏幕X - width / 2;
        const top = 屏幕Y + ports.cellSize * 0.4;
        ports.ctx.fillStyle = '#330000';
        ports.ctx.fillRect(left, top, width, 3);
        ports.ctx.fillStyle = share > 0.3 ? '#4caf50' : '#ff4444';
        ports.ctx.fillRect(left, top, width * share, 3);
      }
      if (downed) {
        ports.ctx.fillStyle = '#ff4444';
        ports.ctx.fillText('倒地', 屏幕X, 屏幕Y + ports.cellSize * 0.1);
        // Next to a downed teammate, say how to help: the server turns interact into a revive.
        const self = ports.localPosition;
        if (isAdjacentRescuePosition(self, p, ports.partyWalkThrough)) {
          ports.ctx.fillStyle = '#4caf50';
          ports.ctx.fillText(
            `按 ${String(ports.interactKey).toUpperCase()} 救援`,
            屏幕X,
            屏幕Y - ports.cellSize * 0.85,
          );
        }
      }
    }
  }
  // Pings come from other players over protocol v2, so they exist only with a v2 roster.
  if (now !== undefined) {
    drawPartyPings(ports, now);
    drawOffscreenPartyMarkers(ports, outside, now);
  }
}

const inView = (ports, x, y) =>
  x >= ports.camera.offsetX &&
  x < ports.camera.offsetX + ports.camera.size &&
  y >= ports.camera.offsetY &&
  y < ports.camera.offsetY + ports.camera.size;

/**
 * Teammates and pings outside the view get an arrow on the edge of the map pointing at them, with
 * the name (or ping) and the distance in cells, so a party can find each other and answer a ping.
 */
function drawOffscreenPartyMarkers(ports, players, now) {
  const half = ports.camera.size / 2;
  const centerX = ports.camera.x + half;
  const centerY = ports.camera.y + half;
  const marker = (x, y, color, label) => {
    const dx = x + 0.5 - centerX;
    const dy = y + 0.5 - centerY;
    const reach = Math.max(Math.abs(dx), Math.abs(dy));
    if (!(reach > 0)) return;
    const extent = half * ports.cellSize - 14;
    const screenX = half * ports.cellSize + (dx / reach) * extent;
    const screenY = half * ports.cellSize + (dy / reach) * extent;
    const angle = Math.atan2(dy, dx);
    const ctx = ports.ctx;
    ctx.save();
    ctx.translate(screenX, screenY);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -7);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    const fontSize = Math.max(10, ports.cellSize * 0.25);
    const text = `${label} ${Math.round(Math.abs(dx) + Math.abs(dy))}格`;
    ctx.font = `${fontSize}px sans-serif`;
    const width = ctx.measureText(text).width;
    // Labels sit inside the edge next to their arrow; a label that would cover an earlier one moves
    // a line further inward until it is clear.
    const anchorX = screenX - Math.sign(dx) * 10;
    const left = dx > 0 ? anchorX - width : anchorX;
    let top = dy > 0 ? screenY - 8 - fontSize : screenY + 8;
    const step = (dy > 0 ? -1 : 1) * (fontSize + 2);
    const overlaps = (box) =>
      left < box.left + box.width &&
      box.left < left + width &&
      top < box.top + box.height &&
      box.top < top + fontSize;
    for (let tries = 0; tries < 12 && labels.some(overlaps); tries++) top += step;
    labels.push({ left, top, width, height: fontSize });
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(text, left, top);
  };
  const labels = [];
  for (const group of players) {
    const { player } = group;
    marker(player.x, player.y, player.倒地 ? '#ff4444' : '#00AAFF', partyMarkerLabel(group) || '冒险者');
  }
  for (const ping of ports.pings ?? []) {
    if (now - ping.at >= PING_LIFETIME_MS || inView(ports, ping.x, ping.y) || !visible(ports, ping)) continue;
    marker(
      ping.x,
      ping.y,
      pingColors[ping.kind] ?? pingColors.look,
      pingLabels[ping.kind] ?? pingLabels.look,
    );
  }
}

const pingColors = { look: '#FFD700', help: '#4caf50', danger: '#ff4444', loot: '#00e5ff' };
const pingLabels = { look: '看这里', help: '求助', danger: '危险', loot: '宝物' };

/** Map pings: a ring that expands and fades over its lifetime. */
function drawPartyPings(ports, now) {
  for (const ping of ports.pings ?? []) {
    const age = (now - ping.at) / PING_LIFETIME_MS;
    if (!(age >= 0 && age < 1) || !visible(ports, ping)) continue;
    const 屏幕X = (ping.x - ports.camera.x + 0.5) * ports.cellSize;
    const 屏幕Y = (ping.y - ports.camera.y + 0.5) * ports.cellSize;
    ports.ctx.globalAlpha = 1 - age;
    ports.ctx.strokeStyle = pingColors[ping.kind] ?? pingColors.look;
    ports.ctx.lineWidth = 2;
    ports.ctx.beginPath();
    ports.ctx.arc(屏幕X, 屏幕Y, ports.cellSize * (0.3 + age * 0.6), 0, Math.PI * 2);
    ports.ctx.stroke();
    ports.ctx.globalAlpha = 1;
  }
}

/**
 * Chat bubbles over whoever spoke: a remote player at its drawn position, or the local player at
 * `viewer` (screen coordinates) when the server echoes their own line. Lines from players not on
 * screen stay in the log only.
 */
export function drawPartyChats(ports, viewer) {
  const chats = ports.chats;
  if (!chats || chats.length === 0) return;
  const now = ports.clock.now();
  const latest = new Map();
  for (const chat of chats) if (now - chat.at < CHAT_BUBBLE_MS) latest.set(chat.id, chat);
  for (const [id, chat] of latest) {
    let x;
    let y;
    if (id != null && id === ports.localPlayerId) {
      x = viewer.x;
      y = viewer.y;
    } else {
      const player = (ports.remotePlayers ?? []).find((entry) => entry.id === id);
      if (!player || !('movedAt' in player)) continue;
      if (
        player.x < ports.camera.offsetX ||
        player.x >= ports.camera.offsetX + ports.camera.size ||
        player.y < ports.camera.offsetY ||
        player.y >= ports.camera.offsetY + ports.camera.size
      )
        continue;
      const glide = visualPosition(player, now);
      if (!visible(ports, player) || !visible(ports, glide)) continue;
      x = (glide.x - ports.camera.x + 0.5) * ports.cellSize;
      y = (glide.y - ports.camera.y + 0.5) * ports.cellSize;
    }
    drawBubble(
      ports,
      chat.text,
      x,
      y - ports.cellSize * 0.8,
      1 - Math.max(0, (now - chat.at) / CHAT_BUBBLE_MS - 0.8) * 5,
    );
  }
}

function drawBubble(ports, text, x, bottom, alpha) {
  const ctx = ports.ctx;
  const size = Math.max(11, ports.cellSize * 0.3);
  ctx.font = `${size}px sans-serif`;
  const shown = text.length > 40 ? `${text.slice(0, 39)}…` : text;
  const width = ctx.measureText(shown).width + size;
  const height = size * 1.6;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.fillRect(x - width / 2, bottom - height, width, height);
  ctx.strokeStyle = '#00AAFF';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - width / 2, bottom - height, width, height);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shown, x, bottom - height / 2);
  ctx.globalAlpha = 1;
}

export function drawDungeonPlayer(ports, position) {
  const 玩家屏幕X = position.x,
    玩家屏幕Y = position.y;
  const cue = ports.playerInputFeedback;
  const hexArray_ = [];
  if (ports.actor.statuses.length > 0) {
    ports.actor.statuses.forEach((item) => {
      hexArray_.push(item.颜色);
    });
    ports.ctx.fillStyle = Reflect.apply(ports.effects.getBlendColors(ports.actor), undefined, [hexArray_]);
  } else {
    ports.ctx.fillStyle = '#ff4444';
  }
  Reflect.apply(ports.effects.getSetStroke(ports.actor), undefined, [ports.ctx, cue ? '#FFD66B' : '#ffffff']);
  if (ports.terminal) {
    if (cue) ports.ctx.fillStyle = '#FFD66B';
    ports.ctx.font = `bold ${ports.cellSize * 0.9}px 'Courier New', monospace`;
    ports.ctx.textAlign = 'center';
    ports.ctx.textBaseline = 'middle';
    ports.ctx.fillText('@', 玩家屏幕X, 玩家屏幕Y);
  } else {
    ports.ctx.beginPath();
    ports.ctx.arc(玩家屏幕X, 玩家屏幕Y, ports.cellSize / 3, 0, Math.PI * 2);
    ports.ctx.fill();
    ports.ctx.stroke();
  }
  if (cue) drawInputCue(ports, position, cue);
}

function drawInputCue(ports, { x, y }, cue) {
  const { ctx, cellSize: size } = ports;
  const target = cue.target;
  if (cue.swing !== undefined) {
    const progress = Math.max(0, Math.min(1, (ports.clock.now() - cue.startedAt) / (cue.until - cue.startedAt)));
    const angle = cue.swing + (progress - 0.35) * 1.55;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.strokeStyle = '#FFD66B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, size * 0.54, angle - 0.5, angle + 0.5);
    ctx.stroke();
    ctx.restore();
  }
  if (target && inView(ports, target.x, target.y) && visible(ports, target)) {
    const tx = (target.x - ports.camera.x + 0.5) * size;
    const ty = (target.y - ports.camera.y + 0.5) * size;
    ctx.save();
    ctx.strokeStyle = '#FFD66B';
    ctx.lineWidth = 2;
    ctx.strokeRect(tx - size * 0.29, ty - size * 0.29, size * 0.58, size * 0.58);
    ctx.restore();
  } else if (cue.type === 'move') {
    const angle = Math.atan2(cue.dy, cue.dx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = '#FFD66B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(size * 0.38, -size * 0.09);
    ctx.lineTo(size * 0.49, 0);
    ctx.lineTo(size * 0.38, size * 0.09);
    ctx.stroke();
    ctx.restore();
  } else if (cue.icon) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ports.effects.getDrawIcon(ports.actor)(ctx, cue.icon, x, y - size * 0.62, size * 0.36, '#FFD66B');
    ctx.restore();
    ports.effects.getSyncContext()(ctx);
  }
  if (cue.caption) drawBubble(ports, cue.caption, x, y - size * 0.8, 1);
}
