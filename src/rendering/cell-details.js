import { cellDoorArrow } from './cell-direction.js';
// Context and size stay live at every drawing call; only projected x/y are captured.
export function drawCellWallSides(ports, cell, frame) {
  const { 屏幕X, 屏幕Y } = frame;
  if (cell.墙壁.右) {
    ports.ctx.moveTo(屏幕X + ports.cellSize, 屏幕Y);
    ports.ctx.lineTo(屏幕X + ports.cellSize, 屏幕Y + ports.cellSize);
  }
  if (cell.墙壁.下) {
    ports.ctx.moveTo(屏幕X + ports.cellSize, 屏幕Y + ports.cellSize);
    ports.ctx.lineTo(屏幕X, 屏幕Y + ports.cellSize);
  }
  if (cell.墙壁.左) {
    ports.ctx.moveTo(屏幕X, 屏幕Y + ports.cellSize);
    ports.ctx.lineTo(屏幕X, 屏幕Y);
  }
  ports.ctx.stroke();
}
export function drawCellNoise(ports, cell, frame) {
  const { 屏幕X, 屏幕Y } = frame;
  if (
    ports.options.画面增强 &&
    (cell.背景类型 === ports.data.单元格类型.房间 ||
      cell.背景类型 === ports.data.单元格类型.走廊 ||
      cell.环境)
  ) {
    const 噪点数量 = cell.环境 ? 12 : 8;
    const 透明度 = cell.环境 === ports.data.环境类型.水 ? 0.4 : 0.2;
    Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [
      ports.ctx,
      `rgba(255, 255, 255, ${透明度})`,
    ]);
    for (let i = 0; i < 噪点数量; i++) {
      const seed = cell.x * 13 + cell.y * 37 + i * 7;
      const randX = (Math.sin(seed) * 10000) % 1;
      const randY = (Math.cos(seed) * 10000) % 1;
      const 噪点X = 屏幕X + Math.floor(Math.abs(randX) * ports.cellSize);
      const 噪点Y = 屏幕Y + Math.floor(Math.abs(randY) * ports.cellSize);
      ports.ctx.fillRect(噪点X, 噪点Y, 1, 1);
    }
  }
}
export function drawCellDoorArrow(ports, cell, frame) {
  const { 屏幕X, 屏幕Y, 字体 } = frame;
  if (
    cell.isOneWay &&
    cell.oneWayAllowedDirection &&
    [ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(cell.背景类型)
  ) {
    const arrow = cellDoorArrow(cell);
    const arrowX = 屏幕X + ports.cellSize / 2;
    const arrowY = 屏幕Y + ports.cellSize / 2;
    Reflect.apply(ports.effects.getSetFont(ports.actor), undefined, [ports.ctx, 字体.arrowSans]);
    Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, 'rgba(255, 255, 255, 0.85)']);
    Reflect.apply(ports.effects.getSetShadow(ports.actor), undefined, [
      ports.ctx,
      'rgba(0, 0, 0, 0.5)',
      3,
      1,
      1,
    ]);
    ports.ctx.fillText(arrow, arrowX, arrowY);
    Reflect.apply(ports.effects.getSetShadow(ports.actor), undefined, [ports.ctx, 'transparent', 0, 0, 0]);
  }
}
