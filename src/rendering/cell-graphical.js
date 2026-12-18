import { graphicalCellEnvironmentColor } from './cell-environment.js';
import { drawCellNoise, drawCellWallSides, drawCellDoorArrow } from './cell-details.js';
export function drawGraphicalCell(ports, cell, frame) {
  const { 屏幕X, 屏幕Y, 房间实例, 游戏时未探索 } = frame;

  if (
    ports.world.地牢生成方式 === 'cave' &&
    !cell.已揭示 &&
    ports.mode !== '地图编辑器' &&
    !ports.actor.attributes.透视
  ) {
    return;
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
      return;
    }
  }

  if (游戏时未探索 && !(ports.mode === '图鉴')) return;
  if (drawGraphicalCellBackground(ports, cell, frame)) return;
  drawCellNoise(ports, cell, frame);
  drawGraphicalCellWalls(ports, cell, frame);
  drawCellDoorArrow(ports, cell, frame);
  if (cell.关联物品)
    Reflect.apply(ports.effects.getCellMethod(ports.actor), undefined, [cell, '绘制物品', 屏幕X, 屏幕Y]);
}
export function drawGraphicalCellBackground(ports, cell, frame) {
  const { 屏幕X, 屏幕Y, 房间实例 } = frame;
  let 背景颜色;
  if (cell.环境) {
    背景颜色 = graphicalCellEnvironmentColor(ports, cell);
  } else if (房间实例 && 房间实例.类型 === '隐藏解谜棋盘') {
    背景颜色 = (cell.x + cell.y) % 2 === 0 ? '#CCCCCC' : '#444444';
  } else {
    switch (cell.背景类型) {
      case ports.data.单元格类型.房间:
        背景颜色 = '#3a506b';
        break;
      case ports.data.单元格类型.走廊:
        背景颜色 = '#2b2d42';
        break;
      case ports.data.单元格类型.门:
        背景颜色 = '#8b4513';
        break;
      case ports.data.单元格类型.上锁的门:
        背景颜色 = ports.data.颜色表[cell.颜色索引];
        break;
      case ports.data.单元格类型.楼梯下楼:
      case ports.data.单元格类型.楼梯上楼:
        Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, '#3a506b']);
        ports.ctx.fillRect(屏幕X, 屏幕Y, ports.cellSize, ports.cellSize);
        Reflect.apply(ports.effects.getCellMethod(ports.actor), undefined, [cell, '绘制物品', 屏幕X, 屏幕Y]);
        return true;
      default:
        背景颜色 = '#1a1a1a';
    }
  }

  Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, 背景颜色]);
  ports.ctx.fillRect(屏幕X, 屏幕Y, ports.cellSize, ports.cellSize);
}
export function drawGraphicalCellWalls(ports, cell, frame) {
  const { 屏幕X, 屏幕Y } = frame;
  Reflect.apply(ports.effects.getSetStroke(ports.actor), undefined, [
    ports.ctx,
    cell.背景类型 === ports.data.单元格类型.上锁的门 ? '#ffd700' : '#e0e0e0',
  ]);
  ports.ctx.lineWidth = 2;
  ports.ctx.beginPath();

  if (cell.墙壁.上) {
    if (cell.背景类型 === ports.data.单元格类型.门 || cell.背景类型 === ports.data.单元格类型.上锁的门) {
      ports.ctx.moveTo(屏幕X + ports.cellSize / 3, 屏幕Y);
      ports.ctx.lineTo(屏幕X + (ports.cellSize * 2) / 3, 屏幕Y);
    } else {
      ports.ctx.moveTo(屏幕X, 屏幕Y);
      ports.ctx.lineTo(屏幕X + ports.cellSize, 屏幕Y);
    }
  }
  drawCellWallSides(ports, cell, frame);
}
