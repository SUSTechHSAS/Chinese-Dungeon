export function drawCellItemIcon(ports, cell, frame) {
  const { 屏幕X, 屏幕Y, isRevealedTrap } = frame;
  const key =
    (isRevealedTrap ? cell.关联物品.自定义数据.get('激活后图标') : cell.关联物品.显示图标) ||
    (cell.关联物品.类型 === '楼梯'
      ? cell.类型 === ports.data.单元格类型.楼梯下楼
        ? ports.icons.下楼楼梯
        : ports.icons.上楼楼梯
      : cell.关联物品.名称);
  const iconSize = ports.cellSize * 0.8;
  const iconColor = Reflect.apply(ports.effects.getCellMethod(ports.actor), undefined, [
    cell,
    '获取物品颜色',
  ]);
  const iconScreenX = 屏幕X + ports.cellSize / 2;
  const iconScreenY = 屏幕Y + ports.cellSize / 2;

  if (ports.terminal) {
    Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [
      ports.ctx,
      Reflect.apply(ports.effects.getCellMethod(ports.actor), undefined, [cell, '获取物品颜色']),
    ]);
    Reflect.apply(ports.effects.getSetFont(ports.actor), undefined, [
      ports.ctx,
      Reflect.apply(ports.effects.getFonts(ports.actor), undefined, [ports.cellSize]).monoBold,
    ]);
    const 字符 = key || '§';
    ports.ctx.fillText(字符, 屏幕X + ports.cellSize / 2, 屏幕Y + ports.cellSize / 2);
    if (frame.isFence) return false;
    ports.ctx.restore();
    return true;
  }
  Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [
    ports.ctx,
    Reflect.apply(ports.effects.getCellMethod(ports.actor), undefined, [cell, '获取物品颜色']),
  ]);
  if (ports.options.物品光晕 && cell.颜色索引 < ports.data.颜色表.length) {
    Reflect.apply(ports.effects.getSetShadow(ports.actor), undefined, [
      ports.ctx,
      Reflect.apply(ports.effects.getCellMethod(ports.actor), undefined, [cell, '获取物品颜色']),
      15,
      0,
      0,
    ]);
  }

  Reflect.apply(ports.effects.getDrawIcon(ports.actor), undefined, [
    ports.ctx,
    key,
    iconScreenX,
    iconScreenY,
    iconSize,
    iconColor,
  ]);
  Reflect.apply(ports.effects.getSetShadow(ports.actor), undefined, [ports.ctx, 'transparent', 0, 0, 0]);
}
