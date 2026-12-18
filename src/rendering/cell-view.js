import { drawTerminalCell } from './cell-terminal.js';
import { drawGraphicalCell } from './cell-graphical.js';
import { hasViewedRoom } from './cell-visibility.js';
export function drawCell(ports, cell) {
  const 屏幕X = (cell.x - ports.camera.x) * ports.cellSize;
  const 屏幕Y = (cell.y - ports.camera.y) * ports.cellSize;
  const 房间ID = ports.world.房间地图[cell.y][cell.x];
  const 字体 = Reflect.apply(ports.effects.getFonts(ports.actor), undefined, [ports.cellSize]);
  Reflect.apply(ports.effects.getSetAlign(ports.actor), undefined, [ports.ctx, 'center', 'middle']);
  const 房间实例 = ports.world.房间列表.find((t) => t.id == 房间ID);
  const 游戏时未探索 =
    ports.mode !== '地图编辑器' &&
    房间ID !== -1 &&
    !hasViewedRoom(ports.actor, 房间ID) &&
    !ports.actor.attributes.透视;
  const 编辑器时未探索 = ports.mode === '编辑器游玩' && 房间实例 && !ports.actor.visitedRooms.has(房间ID);

  const frame = { 屏幕X, 屏幕Y, 字体, 房间实例, 游戏时未探索, 编辑器时未探索 };
  if (ports.terminal) return drawTerminalCell(ports, cell, frame);
  return drawGraphicalCell(ports, cell, frame);
}
export function cellItemColor(ports, cell) {
  if (cell.类型 === ports.data.单元格类型.楼梯下楼 || cell.类型 === ports.data.单元格类型.楼梯上楼)
    return '#fff';
  return cell.关联物品 ? cell.关联物品.颜色表[cell.关联物品.颜色索引] || '#FFFFFF' : '#FFFFFF';
}
