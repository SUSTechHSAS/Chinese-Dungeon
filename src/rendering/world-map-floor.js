import { getActiveEquipment } from '../features/player/equipment-query.js';
import { drawTerminalWorldMapCell, drawGraphicalWorldMapCell, drawWorldMapItem } from './world-map-cells.js';
import {
  worldMapCellSize as 单元格尺寸,
  isWorldMapRoomVisible,
  drawWorldMapSegments,
} from './world-map-style.js';
export function selectWorldMapFloor(ports) {
  return ports.state.当前查看楼层 === ports.world.当前层数
    ? {
        地牢: ports.world.地牢,
        房间列表: ports.world.房间列表,
        房间地图: ports.world.房间地图,
        所有怪物: ports.world.所有怪物,
        玩家位置: ports.actor.position,
        已访问房间: ports.viewedRooms ?? ports.actor.visitedRooms,
        地牢生成方式: ports.world.地牢生成方式,
        已揭示洞穴格子: ports.actor.revealedCells,
      }
    : ports.world.所有地牢层.get(ports.state.当前查看楼层);
}
export function prepareWorldMapFloor(ports, floorData) {
  const 玩家定位器地图 = getActiveEquipment(ports.actor).find(
    (item) => item instanceof ports.types.定位器地图,
  );
  const 墙壁线宽 = 2 / ports.state.缩放等级;

  let 本地地牢 = floorData.地牢;
  let 下楼房间 = null;
  if (!本地地牢) 本地地牢 = floorData.地牢数组;
  if (玩家定位器地图 && 本地地牢) {
    for (let y = 0; y < 本地地牢.length; y++) {
      for (let x = 0; x < (本地地牢[y]?.length ?? 0); x++) {
        const 单元格 = 本地地牢[y]?.[x];
        if (
          单元格 &&
          (单元格.类型 === ports.data.单元格类型.楼梯下楼 || 单元格.关联物品 instanceof ports.types.旗帜)
        ) {
          if (floorData?.房间地图?.[y]?.[x] > 0) {
            下楼房间 = floorData.房间地图[y][x];
          }
          if (floorData?.已揭示洞穴格子?.add) floorData?.已揭示洞穴格子?.add(`${x},${y}`);
          break;
        }
      }
      if (下楼房间 !== null) break;
    }
  }
  return { floorData, 玩家定位器地图, 墙壁线宽, 本地地牢, 下楼房间 };
}
export function drawWorldMapCells(ports, ctx, frame) {
  const { floorData, 玩家定位器地图, 墙壁线宽, 本地地牢, bounds } = frame;
  let 下楼房间 = frame.下楼房间;
  for (let y = bounds?.top ?? 0; y < 本地地牢.length && (!bounds || y < bounds.bottom); y++) {
    for (let x = bounds?.left ?? 0; x < (本地地牢[y]?.length ?? 0) && (!bounds || x < bounds.right); x++) {
      const 单元格 = 本地地牢[y]?.[x];
      const 房间ID = floorData?.房间地图?.[y]?.[x];
      if (!单元格) continue;
      if (
        !ports.developer &&
        floorData.地牢生成方式 === 'cave' &&
        !单元格.已揭示 &&
        !(玩家定位器地图 && 单元格.类型 == ports.data.单元格类型.楼梯下楼) &&
        !(玩家定位器地图 && 单元格.关联物品 instanceof ports.types.旗帜) &&
        ports.mode !== '地图编辑器'
      )
        continue;
      const 已访问 = floorData?.已访问房间?.has(房间ID) || 房间ID === -1;

      if (
        isWorldMapRoomVisible(
          ports,
          已访问,
          () => floorData?.房间列表?.find((r) => r && r.id === 房间ID)?.类型,
          () => 房间ID,
          下楼房间,
        )
      ) {
        if (ports.terminal) drawTerminalWorldMapCell(ports, ctx, 单元格);
        else drawGraphicalWorldMapCell(ports, ctx, 单元格, x, y, 墙壁线宽);
        frame.下楼房间 = 下楼房间;
        下楼房间 = drawWorldMapItem(ports, ctx, frame, 单元格, x, y);
      }
    }
  }
  frame.下楼房间 = 下楼房间;
}
function isWorldMapWallCellVisible(ports, frame, x, y) {
  const { floorData, 玩家定位器地图, 本地地牢, 下楼房间 } = frame;
  const cell = 本地地牢[y]?.[x];
  if (!cell) return false;
  if (
    !ports.developer &&
    floorData.地牢生成方式 === 'cave' &&
    !cell.已揭示 &&
    !(玩家定位器地图 && cell.类型 == ports.data.单元格类型.楼梯下楼) &&
    !(玩家定位器地图 && cell.关联物品 instanceof ports.types.旗帜) &&
    ports.mode !== '地图编辑器'
  )
    return false;
  const roomId = floorData?.房间地图?.[y]?.[x];
  const visited = floorData?.已访问房间?.has(roomId) || roomId === -1;
  return isWorldMapRoomVisible(
    ports,
    visited,
    () => floorData?.房间列表?.find((room) => room && room.id === roomId)?.类型,
    () => roomId,
    下楼房间,
  );
}
export function drawWorldMapWalls(ports, ctx, frame) {
  const { 墙壁线宽, 本地地牢, bounds } = frame;
  const horizontalWalls = [];
  const verticalWalls = [];
  const left = bounds?.left ?? 0;
  const top = bounds?.top ?? 0;
  for (let y = top; y < 本地地牢.length && (!bounds || y < bounds.bottom); y++) {
    for (let x = left; x < (本地地牢[y]?.length ?? 0) && (!bounds || x < bounds.right); x++) {
      const cell = 本地地牢[y][x];
      if (!isWorldMapWallCellVisible(ports, frame, x, y)) continue;

      if (
        cell.墙壁.上 &&
        (x === left || !isWorldMapWallCellVisible(ports, frame, x - 1, y) || !本地地牢[y][x - 1].墙壁.上)
      ) {
        let endX = x;
        while (
          endX + 1 < 本地地牢[y].length &&
          (!bounds || endX + 1 < bounds.right) &&
          isWorldMapWallCellVisible(ports, frame, endX + 1, y) &&
          本地地牢[y][endX + 1].墙壁.上
        ) {
          endX++;
        }
        horizontalWalls.push({ x1: x, y1: y, x2: endX + 1, y2: y });
      }
      if (
        cell.墙壁.左 &&
        (y === top || !isWorldMapWallCellVisible(ports, frame, x, y - 1) || !本地地牢[y - 1][x].墙壁.左)
      ) {
        let endY = y;
        while (
          endY + 1 < 本地地牢.length &&
          (!bounds || endY + 1 < bounds.bottom) &&
          isWorldMapWallCellVisible(ports, frame, x, endY + 1) &&
          本地地牢[endY + 1][x].墙壁.左
        ) {
          endY++;
        }
        verticalWalls.push({ x1: x, y1: y, x2: x, y2: endY + 1 });
      }
    }
  }

  ctx.strokeStyle = '#e0e0e0';
  ctx.lineWidth = 墙壁线宽;
  ctx.beginPath();
  drawWorldMapSegments(ctx, horizontalWalls);
  drawWorldMapSegments(ctx, verticalWalls);
  ctx.stroke();
}
export function drawWorldMapFog(ports, ctx, frame) {
  const { floorData, 下楼房间, bounds } = frame;
  floorData?.房间列表?.forEach((房间) => {
    const 已访问 = floorData?.已访问房间?.has(房间.id);
    if (
      isWorldMapRoomVisible(
        ports,
        已访问,
        () => 房间.类型,
        () => 房间.id,
        下楼房间,
      )
    )
      return;
    if (ports.terminal) {
      for (let y = bounds ? Math.max(房间.y, bounds.top) : 房间.y;
        y < 房间.y + 房间.h && (!bounds || y < bounds.bottom); y++) {
        for (let x = bounds ? Math.max(房间.x, bounds.left) : 房间.x;
          x < 房间.x + 房间.w && (!bounds || x < bounds.right); x++) {
          ctx.fillStyle = '#999';
          ctx.font = `${单元格尺寸}px 'Courier New', monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('~', x * 单元格尺寸 + 单元格尺寸 / 2, y * 单元格尺寸 + 单元格尺寸 / 2);
        }
      }
    } else {
      const rx = 房间.x * 单元格尺寸;
      const ry = 房间.y * 单元格尺寸;

      ctx.fillStyle = '#000f';
      ctx.fillRect(rx, ry, 房间.w * 单元格尺寸, 房间.h * 单元格尺寸);
    }
  });
}
