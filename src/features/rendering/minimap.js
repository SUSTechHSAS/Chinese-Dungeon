import { groupPartyMarkers, partyMarkerLabel, selectMapPartyPlayers } from '../network/map-party.js';

export function drawRuntimeMinimap(actor, ports) {
  // Read once per draw: these are live selectors, and the cell loop below runs 10k times.
  const context = ports.render.minimapContext;
  if (ports.game.minimapSize < 35) return;
  if (ports.world.dungeon.length !== ports.world.dungeonSize) return;
  const minimap = ports.ui.getMinimapCanvas();
  if (
    (ports.world.currentWeather.includes('诡魅') || ports.world.currentWeather.includes('深夜')) &&
    ports.game.mode !== '地图编辑器'
  ) {
    context.fillStyle = '#000000';
    context.fillRect(0, 0, minimap.width, minimap.height);

    context.fillStyle = '#555';
    context.font = '20px Arial';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('地图受到干扰', minimap.width / 2, minimap.height / 2);
    return;
  }

  const scale = minimap.width / ports.world.dungeonSize;
  if (!drawCachedCorridorLayer(ports, context, minimap, scale)) drawCellLayer(ports, context, minimap, scale);
  drawMinimapOverlays(actor, ports, context, scale);
}

/**
 * The background and corridor outlines are the bulk of a minimap draw (one strokeRect per corridor
 * cell, thousands on deep floors) and rarely change. When no plant or flag has to be interleaved
 * with them and the context is in its plain state, the drawn layer is kept as an ImageData snapshot
 * of this same context and put back on later draws; it is redrawn when the set of drawn corridor
 * cells, the size or the line width changes. A separate canvas would not do: the browser may
 * rasterize the on-page canvas differently, so only a snapshot of the minimap itself is
 * pixel-identical to drawing directly.
 */
const corridorLayers = new WeakMap();

function replayCorridorLayer(context, layer) {
  context.putImageData(layer.image, 0, 0);
  context.fillStyle = '#1a1a1a';
  if (layer.hasCorridors) context.strokeStyle = '#666666';
}

function drawCachedCorridorLayer(ports, context, minimap, scale) {
  if (typeof context.getImageData !== 'function' || typeof context.putImageData !== 'function') return false;
  if (
    context.shadowBlur !== 0 ||
    context.globalAlpha !== 1 ||
    context.globalCompositeOperation !== 'source-over'
  )
    return false;
  const transform = context.getTransform?.();
  if (!transform?.isIdentity) return false;
  const dungeon = ports.world.dungeon;
  const size = ports.world.dungeonSize;
  const hideUnrevealed = ports.world.generationMode === 'cave' && ports.game.mode !== '地图编辑器';
  const revealedCaveCells = hideUnrevealed ? ports.world.revealedCaveCells : null;
  const { guardPlant, rangedPlant, flag } = ports.types;
  const visitedRooms = ports.world.visitedRooms;
  const roomMap = ports.world.roomMap;
  const corridorCellType = ports.data.corridorCellType;
  const geometry = `${minimap.width}x${minimap.height}|${size}|${context.lineWidth}`;
  const layer = corridorLayers.get(minimap);
  const cacheByIdentity = ports.render.copyOnWriteTerrain === true;
  // Settled network frames replace changed terrain/exploration. Most teammate position updates
  // keep these exact roots, so they only need to paint their markers over the cached image.
  if (cacheByIdentity && layer?.geometry === geometry && layer.dungeon === dungeon &&
      layer.revealedCaveCells === revealedCaveCells && layer.visitedRooms === visitedRooms &&
      layer.roomMap === roomMap && layer.corridorCellType === corridorCellType &&
      layer.guardPlant === guardPlant && layer.rangedPlant === rangedPlant && layer.flag === flag) {
    replayCorridorLayer(context, layer);
    return true;
  }
  const corridors = [];
  let hash = 0x811c9dc5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (hideUnrevealed && !revealedCaveCells.has(`${x},${y}`)) continue;
      const cell = dungeon[y]?.[x];
      const item = cell?.关联物品;
      if (
        item &&
        (((item instanceof guardPlant || item instanceof rangedPlant) && visitedRooms.has(roomMap[y][x])) ||
          item instanceof flag)
      )
        return false;
      if (cell?.背景类型 === corridorCellType) {
        const index = y * size + x;
        corridors.push(index);
        hash = Math.imul(hash ^ index, 16777619) >>> 0;
      }
    }
  }
  const key = `${geometry}|${corridors.length}|${hash}`;
  let image;
  if (layer?.key === key) {
    replayCorridorLayer(context, layer);
    image = layer.image;
  } else {
    context.fillStyle = '#1a1a1a';
    context.fillRect(0, 0, minimap.width, minimap.height);
    context.strokeStyle = '#666666';
    for (const index of corridors) {
      const x = index % size;
      const y = (index - x) / size;
      context.strokeRect(x * scale, y * scale, scale, scale);
    }
    image = context.getImageData(0, 0, minimap.width, minimap.height);
    // Leave the context as the direct draw would have.
    context.fillStyle = '#1a1a1a';
    if (corridors.length > 0) context.strokeStyle = '#666666';
  }
  if (layer?.key !== key || cacheByIdentity) {
    corridorLayers.set(minimap, {
      key, image, hasCorridors: corridors.length > 0,
      ...(cacheByIdentity ? {
        geometry, dungeon, revealedCaveCells, visitedRooms, roomMap,
        corridorCellType, guardPlant, rangedPlant, flag,
      } : {}),
    });
  }
  return true;
}

function drawCellLayer(ports, context, minimap, scale) {
  context.fillStyle = '#1a1a1a';
  context.fillRect(0, 0, minimap.width, minimap.height);
  const dungeon = ports.world.dungeon;
  if (dungeon.length > 0) {
    const size = ports.world.dungeonSize;
    const hideUnrevealed = ports.world.generationMode === 'cave' && ports.game.mode !== '地图编辑器';
    const revealedCaveCells = hideUnrevealed ? ports.world.revealedCaveCells : null;
    const { guardPlant, rangedPlant, flag } = ports.types;
    const visitedRooms = ports.world.visitedRooms;
    const roomMap = ports.world.roomMap;
    const corridorCellType = ports.data.corridorCellType;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const item = dungeon[y]?.[x]?.关联物品;
        if (hideUnrevealed && !revealedCaveCells.has(`${x},${y}`)) continue;
        if (
          item &&
          (item instanceof guardPlant || item instanceof rangedPlant) &&
          visitedRooms.has(roomMap[y][x]) &&
          ports.render.isVisible?.(x, y) !== false
        ) {
          context.fillStyle = '#228B22';
          context.beginPath();
          context.arc(x * scale + scale / 2, y * scale + scale / 2, scale * 0.7, 0, Math.PI * 2);
          context.fill();
        }
        if (item && item instanceof flag && ports.render.isVisible?.(x, y) !== false) {
          context.fillStyle = '#FFD700';
          context.font = `${scale * 4}px color-emoji`;
          context.textAlign = 'center';
          context.textBaseline = 'middle';
          context.fillText(item.图标, x * scale + scale / 2, y * scale + scale / 2);
        }
        if (dungeon[y][x]?.背景类型 === corridorCellType) {
          context.strokeStyle = '#666666';
          context.strokeRect(x * scale, y * scale, scale, scale);
        }
      }
    }
  }
}

function drawMinimapOverlays(actor, ports, context, scale) {
  ports.world.rooms.forEach((room) => {
    if (!room) return;
    const visited = ports.world.visitedRooms.has(room.id);
    const locked = ports.world.lockedRooms.some((entry) => entry.id === room.id);

    if (locked) {
      const colorIndex = ports.world.lockedRooms.find((entry) => entry.id === room.id).颜色索引;
      context.strokeStyle = ports.data.colors[colorIndex] || '#FFD700';
    } else {
      context.strokeStyle = visited ? '#4caf50' : '#666666';
    }

    context.strokeRect(room.x * scale, room.y * scale, room.w * scale, room.h * scale);

    if (visited) {
      context.fillStyle = '#4caf5022';
      context.fillRect(room.x * scale, room.y * scale, room.w * scale, room.h * scale);
    }
  });
  ports.world.teleportPoints.forEach((point) => {
    if (point.层数 === ports.world.currentFloor && ports.render.isVisible?.(point.x, point.y) !== false) {
      const pointX = point.x * scale + scale / 2;
      const pointY = point.y * scale + scale / 2;
      const radius = scale * 0.8;

      context.shadowColor = '#FF00FF';
      context.shadowBlur = 8;

      context.fillStyle = '#FF00FF';
      context.beginPath();
      context.arc(pointX, pointY, radius, 0, Math.PI * 2);
      context.fill();

      context.shadowBlur = 0;
      context.fillStyle = '#FFFFFF';
      context.beginPath();
      context.arc(pointX, pointY, radius * 0.3, 0, Math.PI * 2);
      context.fill();
    }
  });

  if (ports.game.lastDeath && ports.game.lastDeath.层数 === ports.world.currentFloor &&
      ports.render.isVisible?.(ports.game.lastDeath.x, ports.game.lastDeath.y) !== false) {
    const deathX = ports.game.lastDeath.x * scale;
    const deathY = ports.game.lastDeath.y * scale;
    const markerSize = scale * 2.5;

    context.shadowColor = 'rgba(255, 0, 0, 0.8)';
    context.shadowBlur = 10;

    context.fillStyle = 'rgba(200, 0, 0, 0.8)';
    context.beginPath();
    context.arc(deathX + scale / 2, deathY + scale / 2, markerSize * 0.5, 0, Math.PI * 2);
    context.fill();

    context.shadowBlur = 0;

    context.font = `${markerSize * 0.8}px color-emoji`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#FFFFFF';
    context.fillText(ports.render.icons.死亡图标, deathX + scale / 2, deathY + scale / 2 + markerSize * 0.05);
  }

  context.shadowColor = 'transparent';
  context.shadowBlur = 0;

  context.fillStyle = '#ff0000';
  context.beginPath();
  context.arc(actor.position.x * scale, actor.position.y * scale, Math.max(3, scale / 2), 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2;
  context.stroke();
  actor.activePets.forEach((pet) => {
    if (pet && pet.是否已放置 && pet.层数 == ports.world.currentFloor &&
        ports.render.isVisible?.(pet.x, pet.y) !== false) {
      const petX = pet.x * scale;
      const petY = pet.y * scale;
      const petIconRadius = Math.max(2, scale / 2.5);

      context.fillStyle = '#2196F3';
      context.beginPath();
      context.arc(petX, petY, petIconRadius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#FFFFFF';
      context.lineWidth = 1;
      context.stroke();
    }
  });
  drawMinimapParty(ports, context, scale);
  const markers = ports.render.mapMarkers.get(ports.world.currentFloor) || [];
  markers.forEach((marker) => {
    if (ports.render.isVisible?.(marker.x, marker.y) === false) return;
    context.fillStyle = '#FFD700';
    context.font = `${scale * 3}px color-emoji`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(marker.icon, (marker.x + 0.5) * scale, (marker.y + 0.5) * scale);
  });

  context.shadowColor = 'transparent';
  context.shadowBlur = 0;

  context.fillStyle = '#ff0000';
  context.beginPath();
  context.arc(actor.position.x * scale, actor.position.y * scale, Math.max(3, scale / 2), 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2;
  context.stroke();
  actor.activePets.forEach((pet) => {
    if (pet && pet.是否已放置 && pet.层数 == ports.world.currentFloor &&
        ports.render.isVisible?.(pet.x, pet.y) !== false) {
      const petX = pet.x * scale;
      const petY = pet.y * scale;
      const petIconRadius = Math.max(2, scale / 2.5);

      context.fillStyle = '#2196F3';
      context.beginPath();
      context.arc(petX, petY, petIconRadius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#FFFFFF';
      context.lineWidth = 1;
      context.stroke();
    }
  });

  const visionRadius = Math.floor(ports.render.cameraDisplaySize / 2);
  const visionX = (actor.position.x - visionRadius) * scale;
  const visionY = (actor.position.y - visionRadius) * scale;
  const visionSize = ports.render.cameraDisplaySize * scale;

  context.strokeStyle = '#ffd700';
  context.lineWidth = 1;
  context.strokeRect(visionX, visionY, visionSize, visionSize);
}

export function drawSavedLevelMinimap(levelData, canvasId, ports) {
  const floorData = levelData.所有地牢层数据[levelData.当前层数];
  if (!floorData) return;

  const minimap = ports.ui.getCanvas(canvasId);
  const context = minimap.getContext('2d');
  minimap.width = 300;
  minimap.height = 300;

  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;

  const updateBounds = (x, y) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };

  if (floorData.房间列表) {
    floorData.房间列表.forEach((room) => {
      if (room) {
        updateBounds(room.x, room.y);
        updateBounds(room.x + room.w - 1, room.y + room.h - 1);
      }
    });
  }

  if (floorData.序列化地牢格子) {
    floorData.序列化地牢格子.forEach((row, y) => {
      row.forEach((cellData, x) => {
        if (cellData && cellData.背景类型 === 2) {
          updateBounds(x, y);
        }
      });
    });
  }

  if (minX === Infinity) {
    context.fillStyle = '#000';
    context.fillRect(0, 0, minimap.width, minimap.height);
    context.fillStyle = '#555';
    context.font = '20px Arial';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('无地图数据', minimap.width / 2, minimap.height / 2);
    return;
  }

  const mapWidth = maxX - minX + 1;
  const mapHeight = maxY - minY + 1;
  const padding = 10;

  const scale = Math.min(
    (minimap.width - padding * 2) / mapWidth,
    (minimap.height - padding * 2) / mapHeight,
  );

  const offsetX = (minimap.width - mapWidth * scale) / 2;
  const offsetY = (minimap.height - mapHeight * scale) / 2;

  context.fillStyle = '#1a1a1a';
  context.fillRect(0, 0, minimap.width, minimap.height);

  context.strokeStyle = '#666666';
  context.lineWidth = 0.5;
  if (floorData.序列化地牢格子) {
    floorData.序列化地牢格子.forEach((row, y) => {
      row.forEach((cellData, x) => {
        if (cellData && cellData.背景类型 === ports.data.corridorCellType) {
          const drawX = (x - minX) * scale + offsetX;
          const drawY = (y - minY) * scale + offsetY;
          context.strokeRect(drawX, drawY, scale, scale);
        }
      });
    });
  }

  if (floorData.房间列表) {
    floorData.房间列表.forEach((room) => {
      if (!room) return;
      const isLocked = floorData.上锁房间列表?.some((entry) => entry.id === room.id);

      context.strokeStyle = isLocked ? '#FFD700' : '#4caf50';
      context.lineWidth = 1;

      const drawX = (room.x - minX) * scale + offsetX;
      const drawY = (room.y - minY) * scale + offsetY;
      const drawWidth = room.w * scale;
      const drawHeight = room.h * scale;

      context.strokeRect(drawX, drawY, drawWidth, drawHeight);
      context.fillStyle = '#4caf5022';
      context.fillRect(drawX, drawY, drawWidth, drawHeight);
    });
  }

  if (floorData.序列化地上物品) {
    floorData.序列化地上物品.forEach((itemData) => {
      if (itemData && itemData.类名 === '旗帜') {
        const item = itemData.配置;
        context.fillStyle = '#FFD700';
        context.font = `${scale * 2}px color-emoji`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(
          item.图标,
          (item.x - minX) * scale + offsetX + scale / 2,
          (item.y - minY) * scale + offsetY + scale / 2,
        );
      }
    });
  }

  const startPosition = floorData.玩家初始位置 || { x: 50, y: 50 };
  if (startPosition) {
    context.fillStyle = '#ff0000';
    context.beginPath();
    context.arc(
      (startPosition.x - minX) * scale + offsetX,
      (startPosition.y - minY) * scale + offsetY,
      Math.max(2, scale * 0.75),
      0,
      Math.PI * 2,
    );
    context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 0.5;
    context.stroke();
  }
}

const pingColors = { look: '#FFD700', help: '#4caf50', danger: '#ff4444', loot: '#00e5ff' };

/** Teammates (blue, grey when downed) and pings (a ring in the ping's colour) on the minimap. */
function drawMinimapParty(ports, context, scale) {
  const roster = ports.render.partyPlayers ?? [];
  const pings = ports.render.partyPings ?? [];
  if (roster.length === 0 && pings.length === 0) return;
  const players = selectMapPartyPlayers(roster, {
    floor: ports.world.currentFloor,
    currentFloor: ports.world.currentFloor,
    size: ports.world.dungeonSize,
  });
  for (const marker of groupPartyMarkers(players)) {
    const { player } = marker;
    if (ports.render.isVisible?.(player.x, player.y) === false) continue;
    const x = player.x * scale + scale / 2;
    const y = player.y * scale + scale / 2;
    const radius = Math.max(3, scale / 2);
    context.fillStyle = player.倒地 ? '#888888' : '#00AAFF';
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 1;
    context.stroke();
    const label = marker.ai && !player.倒地 ? '' : partyMarkerLabel(marker);
    if (label) {
      context.fillStyle = '#ffffff';
      context.font = `${Math.max(9, scale * 1.5)}px sans-serif`;
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.fillText(label, x + radius + 2, y);
    }
  }
  for (const ping of pings) {
    if (ports.render.isVisible?.(ping.x, ping.y) === false) continue;
    context.strokeStyle = pingColors[ping.kind] ?? pingColors.look;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(
      ping.x * scale + scale / 2,
      ping.y * scale + scale / 2,
      Math.max(5, scale * 1.5),
      0,
      Math.PI * 2,
    );
    context.stroke();
  }
}
