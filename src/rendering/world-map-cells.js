import {
  worldMapCellSize as 单元格尺寸,
  worldMapEnvironment,
  worldMapBackgroundColor,
  worldMapDoorArrow,
  worldMapWallBounds,
  drawWorldMapCellWalls,
} from './world-map-style.js';
export function drawTerminalWorldMapCell(ports, ctx, 单元格) {
  const 屏幕X = 单元格.x * 单元格尺寸;
  const 屏幕Y = 单元格.y * 单元格尺寸;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `${单元格尺寸}px 'Courier New', monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (单元格.环境) {
    const appearance = worldMapEnvironment(ports, 单元格, 'terminal');
    const char = appearance ? appearance.character : '';
    const color = appearance ? appearance.color : '#FFFFFF';
    ctx.fillStyle = color;
    ctx.fillText(char, 屏幕X + 单元格尺寸 / 2, 屏幕Y + 单元格尺寸 / 2);
  } else if (单元格.背景类型 === ports.data.单元格类型.墙壁) {
    ctx.fillText('#', 屏幕X + 单元格尺寸 / 2, 屏幕Y + 单元格尺寸 / 2 + 2);
  } else {
    if (单元格.背景类型 === ports.data.单元格类型.门) {
      if (
        单元格.isOneWay &&
        单元格.oneWayAllowedDirection &&
        [ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(单元格.背景类型)
      ) {
        ctx.save();
        ctx.font = `${单元格尺寸 * 0.7}px 'Courier New', monospace`;
        const arrow = worldMapDoorArrow(单元格);

        const arrowX = 屏幕X + 单元格尺寸 / 2;
        const arrowY = 屏幕Y + 单元格尺寸 / 2;

        ctx.fillText(arrow, arrowX, arrowY);
        ctx.restore();
      } else {
        ctx.fillText('+', 屏幕X + 单元格尺寸 / 2, 屏幕Y + 单元格尺寸 / 2);
      }
    } else if (单元格.背景类型 === ports.data.单元格类型.上锁的门) {
      ctx.fillStyle = ports.data.颜色表[单元格.颜色索引] || '#FFFFFF';
      ctx.fillText('#', 屏幕X + 单元格尺寸 / 2, 屏幕Y + 单元格尺寸 / 2);
    } else if (单元格.背景类型 === ports.data.单元格类型.走廊) {
      ctx.fillStyle = '#555';
      ctx.fillText('·', 屏幕X + 单元格尺寸 / 2, 屏幕Y + 单元格尺寸 / 2);
    } else {
      ctx.fillStyle = '#333';
      ctx.fillText('.', 屏幕X + 单元格尺寸 / 2, 屏幕Y + 单元格尺寸 / 2);
    }
  }
  drawWorldMapCellWalls(ctx, 单元格, worldMapWallBounds(屏幕X, 屏幕Y, true), '#FFFFFF', 1);
}
export function drawGraphicalWorldMapCell(ports, ctx, 单元格, x, y, 墙壁线宽) {
  let 颜色 = ports.data.绘图常量.颜色.默认;
  if (单元格.环境) {
    const appearance = worldMapEnvironment(ports, 单元格, 'graphical');
    if (appearance) 颜色 = appearance.color;
  } else {
    颜色 = worldMapBackgroundColor(ports, 单元格, 颜色);
  }
  ctx.fillStyle = 颜色;
  ctx.fillRect(x * 单元格尺寸, y * 单元格尺寸, 单元格尺寸, 单元格尺寸);
  if (
    单元格.isOneWay &&
    单元格.oneWayAllowedDirection &&
    [ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(单元格.背景类型)
  ) {
    ctx.save();
    ctx.font = `${单元格尺寸 * 0.7}px Arial`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const arrow = worldMapDoorArrow(单元格);

    const arrowX = x * 单元格尺寸 + 单元格尺寸 / 2;
    const arrowY = y * 单元格尺寸 + 单元格尺寸 / 2;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;
    ctx.fillText(arrow, arrowX, arrowY);
    ctx.restore();
  }

  drawWorldMapCellWalls(ctx, 单元格, worldMapWallBounds(x, y), '#e0e0e0', 墙壁线宽);
}
// The item phase has stricter room-map access than the optional locator prescan.
function revealRenderedExit(floorData, x, y, downstairs) {
  if (floorData?.房间地图[y][x] > 0) downstairs = floorData?.房间地图[y][x];
  if (floorData?.已揭示洞穴格子?.add) floorData?.已揭示洞穴格子?.add(`${x},${y}`);
  return downstairs;
}

export function drawWorldMapItem(ports, ctx, frame, 单元格, x, y) {
  const { floorData, 玩家定位器地图 } = frame;
  let 下楼房间 = frame.下楼房间;
  const item = 单元格.关联物品;
  let shouldDraw = false;

  if (
    单元格.关联物品 &&
    (!单元格.关联物品.是否为隐藏物品 || ports.mode === '地图编辑器' || ports.developer)
  ) {
    if (ports.isMarkerVisible?.(x, y) === false &&
        !(玩家定位器地图 && (单元格.类型 === ports.data.单元格类型.楼梯下楼 || item instanceof ports.types.旗帜)))
      return 下楼房间;
    if (item.类型 === '楼梯') {
      if (单元格.类型 === ports.data.单元格类型.楼梯上楼) {
        shouldDraw = true;
      } else if (单元格.类型 === ports.data.单元格类型.楼梯下楼) {
        shouldDraw = true;
        if (玩家定位器地图) {
          下楼房间 = revealRenderedExit(floorData, x, y, 下楼房间);
        }
      }

      if (shouldDraw) {
        ctx.fillStyle = '#fff';
        ctx.font = `${单元格尺寸 * 0.8}px color-emoji`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        Reflect.apply(ports.effects.getDrawIcon(ports.actor), undefined, [
          ctx,
          item.图标,
          (x + 0.5) * 单元格尺寸,
          (y + 0.5) * 单元格尺寸,
          单元格尺寸 * 0.8,
          ctx.fillStyle,
        ]);
      }
      return 下楼房间;
    }
    if (单元格.关联物品 instanceof ports.types.旗帜) {
      if (玩家定位器地图) {
        下楼房间 = revealRenderedExit(floorData, x, y, 下楼房间);
      }
    }

    ctx.fillStyle = 单元格.关联物品.颜色表[单元格.关联物品.颜色索引];
    ctx.font = `${单元格尺寸 * 0.8}px color-emoji`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    Reflect.apply(ports.effects.getDrawIcon(ports.actor), undefined, [
      ctx,
      单元格.关联物品.图标,
      (x + 0.5) * 单元格尺寸,
      (y + 0.5) * 单元格尺寸,
      单元格尺寸 * 0.8,
      ctx.fillStyle,
    ]);
  }
  return 下楼房间;
}
