import { drawCellWallSides } from './cell-details.js';
import { drawTerminalCellEnvironment } from './cell-environment.js';
export function drawTerminalCell(ports, cell, frame) {
  const { 屏幕X, 屏幕Y, 字体 } = frame;
  const cx = 屏幕X + ports.cellSize / 2;
  const cy = 屏幕Y + ports.cellSize / 2;

  const drawCLI = (ch, color, font = 字体.mono) => {
    Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, color]);
    Reflect.apply(ports.effects.getSetFont(ports.actor), undefined, [ports.ctx, font]);
    ports.ctx.fillText(ch, cx, cy);
  };

  if (drawTerminalCellTerrain(ports, cell, frame, drawCLI, cx, cy)) return;
  Reflect.apply(ports.effects.getSetStroke(ports.actor), undefined, [ports.ctx, '#FFFFFF']);
  Reflect.apply(ports.effects.getSetLineWidth(ports.actor), undefined, [ports.ctx, 1]);
  ports.ctx.beginPath();
  if (cell.墙壁.上) {
    ports.ctx.moveTo(屏幕X, 屏幕Y);
    ports.ctx.lineTo(屏幕X + ports.cellSize, 屏幕Y);
  }
  drawCellWallSides(ports, cell, frame);
  if (cell.关联物品)
    Reflect.apply(ports.effects.getCellMethod(ports.actor), undefined, [cell, '绘制物品', 屏幕X, 屏幕Y]);
}
export function drawTerminalCellTerrain(ports, cell, frame, drawCLI, cx, cy) {
  const { 房间实例, 游戏时未探索, 编辑器时未探索 } = frame;
  if (游戏时未探索 || 编辑器时未探索) {
    drawCLI('~', '#999');
    return true;
  }
  if (
    ports.world.地牢生成方式 === 'cave' &&
    !ports.actor.revealedCells.has(`${cell.x},${cell.y}`) &&
    ports.mode !== '地图编辑器' &&
    !ports.actor.attributes.透视
  ) {
    drawCLI('~', '#999');
    return true;
  }
  if (
    ports.world.当前天气效果.includes('深夜') ||
    房间实例?.类型 === '黑暗房间' ||
    ports.actor.statuses.some((s) => s.类型 === '失明')
  ) {
    if (
      !Reflect.apply(ports.effects.getIsLit(ports.actor), undefined, [cell.x, cell.y]) &&
      ports.mode !== '地图编辑器'
    ) {
      drawCLI('~', '#999');
      return true;
    }
  }
  if (!drawTerminalCellEnvironment(ports, cell, drawCLI)) {
    drawTerminalCellBackground(ports, cell, frame, drawCLI, cx, cy);
  }
}
export function drawTerminalCellBackground(ports, cell, frame, drawCLI, cx, cy) {
  const { 字体, 房间实例 } = frame;
  if (房间实例 && 房间实例.类型 === '隐藏解谜棋盘') {
    const isWhite = (cell.x + cell.y) % 2 === 0;
    drawCLI('.', isWhite ? '#999' : '#333');
  } else if (cell.背景类型 === ports.data.单元格类型.墙壁) {
    const 墙壁字符 = Reflect.apply(ports.effects.getWallCharacter(ports.actor), undefined, [cell]);
    Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, '#fff']);
    Reflect.apply(ports.effects.getSetFont(ports.actor), undefined, [ports.ctx, 字体.mono]);
    ports.ctx.fillText(墙壁字符, cx, cy + 2);
  } else {
    if (cell.背景类型 === ports.data.单元格类型.门) {
      if (cell.isOneWay && cell.oneWayAllowedDirection) {
        Reflect.apply(ports.effects.getSetFont(ports.actor), undefined, [ports.ctx, 字体.arrowMono]);
        Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, '#fff']);
        let arrow =
          cell.oneWayAllowedDirection === 'N'
            ? '↑'
            : cell.oneWayAllowedDirection === 'S'
              ? '↓'
              : cell.oneWayAllowedDirection === 'E'
                ? '→'
                : '←';
        ports.ctx.fillText(arrow, cx, cy);
      } else {
        drawCLI('+', '#fff', 字体.arrowMono);
      }
    } else if (cell.背景类型 === ports.data.单元格类型.上锁的门) {
      drawCLI('#', ports.data.颜色表[cell.颜色索引] || '#FFFFFF');
    } else if (cell.背景类型 === ports.data.单元格类型.走廊) {
      Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, '#555']);
      drawCLI('·', '#555');
    } else {
      Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, '#333']);
      drawCLI('.', '#333');
    }
  }
}
