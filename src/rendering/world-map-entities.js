import { worldMapCellSize as 单元格尺寸, isWorldMapRoomVisible } from './world-map-style.js';
import { groupPartyMarkers, partyMarkerLabel, selectMapPartyPlayers } from '../features/network/map-party.js';
import { drawInVisibleGridCells } from './grid-visibility-clip.js';

function isMonsterMapCellVisible(ports, frame, x, y) {
  const { floorData, 本地地牢, 下楼房间 } = frame;
  const cell = 本地地牢[y]?.[x];
  if (!cell || ports.isMarkerVisible?.(x, y) === false) return false;
  if (floorData.地牢生成方式 === 'cave' && !cell.已揭示 && ports.mode !== '地图编辑器' && !ports.developer)
    return false;
  const roomId = floorData.房间地图[y]?.[x];
  const visited = floorData.已访问房间?.has(roomId) || roomId === -1;
  return isWorldMapRoomVisible(
    ports,
    visited,
    () => floorData.房间列表?.find((room) => room && room.id === roomId)?.类型,
    () => roomId,
    下楼房间,
  );
}

export function drawWorldMapMonsters(ports, ctx, frame) {
  const { floorData, 本地地牢, 下楼房间, bounds } = frame;
  if (floorData.所有怪物) {
    floorData.所有怪物.forEach((怪物) => {
      if (怪物.隐身中) return;
      if (bounds &&
        (怪物.x < bounds.left || 怪物.x >= bounds.right || 怪物.y < bounds.top || 怪物.y >= bounds.bottom))
        return;
      if (ports.isMarkerVisible?.(怪物.x, 怪物.y) === false && !(怪物 instanceof ports.types.巨人怪物)) return;
      const 房间ID = floorData?.房间地图[怪物.y][怪物.x];
      if (
        floorData.地牢生成方式 === 'cave' &&
        !本地地牢[怪物.y][怪物.x].已揭示 &&
        ports.mode !== '地图编辑器' &&
        !ports.developer &&
        !(怪物 instanceof ports.types.巨人怪物)
      )
        return;
      const 已访问 = floorData?.已访问房间?.has(房间ID) || 房间ID === -1;
      if (
        isWorldMapRoomVisible(
          ports,
          已访问,
          () => floorData?.房间列表?.find((r) => r && r.id === 房间ID)?.类型,
          () => 房间ID,
          下楼房间,
        ) ||
        怪物 instanceof ports.types.巨人怪物
      ) {
        if (怪物.强化) {
          ctx.fillStyle = '#f00';
          ctx.font = `${单元格尺寸 * 0.8}px color-emoji`;
          if (怪物 instanceof ports.types.巨人怪物)
            ctx.fillStyle = ctx.font = `${单元格尺寸 * 1.8}px color-emoji`;
        } else {
          ctx.fillStyle = '#fff';
          ctx.font = `${单元格尺寸 * 0.8}px color-emoji`;
          if (怪物 instanceof ports.types.巨人怪物) ctx.font = `${单元格尺寸 * 1.8}px color-emoji`;
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (怪物 instanceof ports.types.巨人怪物) {
          drawInVisibleGridCells(
            { ctx, cellSize: 单元格尺寸 },
            { left: 怪物.x, top: 怪物.y, right: 怪物.x + 2, bottom: 怪物.y + 2 },
            (x, y) => isMonsterMapCellVisible(ports, frame, x, y),
            () =>
              Reflect.apply(ports.effects.getDrawIcon(ports.actor), undefined, [
                ctx,
                怪物.图标,
                (怪物.x + 1) * 单元格尺寸,
                (怪物.y + 1) * 单元格尺寸,
                单元格尺寸 * 1.8,
                ctx.fillStyle,
              ]),
          );
          return;
        }
        let 怪物图标 = 怪物.图标;
        if (怪物 instanceof ports.types.水怪 && ports.mode === '地图编辑器') {
          怪物图标 = ports.icons.水怪;
        }
        Reflect.apply(ports.effects.getDrawIcon(ports.actor), undefined, [
          ctx,
          怪物图标,
          (怪物.x + 0.5) * 单元格尺寸,
          (怪物.y + 0.5) * 单元格尺寸,
          单元格尺寸 * 0.8,
          ctx.fillStyle,
        ]);
      }
    });
  }
}
export function drawWorldMapPets(ports, ctx) {
  if (ports.actor.activePets && ports.actor.activePets.length) {
    ports.actor.activePets.forEach((pet) => {
      if (!pet || !pet.是否已放置) return;

      if (pet.层数 !== ports.state.当前查看楼层) return;
      if (ports.isMarkerVisible?.(pet.x, pet.y) === false) return;
      const sx = pet.x * 单元格尺寸 + 单元格尺寸 / 2;
      const sy = pet.y * 单元格尺寸 + 单元格尺寸 / 2;
      ctx.font = `${Math.max(10, Math.floor(单元格尺寸 * 0.9))}px color-emoji`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const 图标 = pet.图标 || ports.icons.宠物 || '🐾';
      ctx.fillStyle = pet.颜色表[pet.颜色索引] || '#ffffff';
      ctx.fillText(图标, sx, sy);
      Reflect.apply(ports.effects.getDrawIcon(ports.actor), undefined, [
        ctx,
        图标,
        sx,
        sy,
        Math.max(10, Math.floor(单元格尺寸 * 0.9)),
        ctx.fillStyle,
      ]);
    });
  }
}
export function drawWorldMapPlayer(ports, ctx, floorData) {
  const 玩家位置 = floorData.玩家位置;
  if (ports.terminal) {
    ctx.fillStyle = '#f00';
    ctx.font = `bold ${单元格尺寸 * 0.9}px 'Courier New', monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('@', (玩家位置.x + 0.5) * 单元格尺寸, (玩家位置.y + 0.5) * 单元格尺寸);
  } else {
    ctx.fillStyle = '#f00';
    ctx.beginPath();
    ctx.arc(
      (玩家位置.x + 0.5) * 单元格尺寸,
      (玩家位置.y + 0.5) * 单元格尺寸,
      单元格尺寸 * 0.4,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2 / ports.state.缩放等级;
    ctx.stroke();
  }
}
export function drawWorldMapMarkers(ports, ctx) {
  const markers = ports.markers.get(ports.state.当前查看楼层) || [];
  markers.forEach((marker) => {
    if (ports.isMarkerVisible?.(marker.x, marker.y) === false) return;
    ctx.font = `${单元格尺寸 * 1.5}px color-emoji`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(marker.icon, (marker.x + 0.5) * 单元格尺寸, (marker.y + 0.5) * 单元格尺寸);
  });
}

export function drawWorldMapParty(ports, ctx) {
  if (!('partyPlayers' in ports)) return;
  const roster = ports.partyPlayers;
  if (!roster?.length) return;
  const players = selectMapPartyPlayers(roster, {
    floor: ports.state.当前查看楼层,
    currentFloor: ports.world.当前层数,
    size: ports.world.地牢大小,
  });
  if (!players.length) return;
  const zoom = ports.state.缩放等级;
  ctx.save();
  for (const marker of groupPartyMarkers(players)) {
    const { player } = marker;
    if (ports.isMarkerVisible?.(player.x, player.y) === false) continue;
    const x = (player.x + 0.5) * 单元格尺寸;
    const y = (player.y + 0.5) * 单元格尺寸;
    const radius = Math.max(单元格尺寸 * 0.4, 3 / zoom);
    ctx.fillStyle = player.倒地 ? '#888888' : '#00AAFF';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1 / zoom;
    ctx.stroke();
    const label = partyMarkerLabel(marker);
    if (label) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `${Math.max(单元格尺寸 * 0.7, 10 / zoom)}px sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + radius + 2 / zoom, y);
    }
  }
  ctx.restore();
}
