export function drawCellBucketBadge(ports, cell, frame) {
  const { 屏幕X, 屏幕Y } = frame;
  if (ports.mode === '地图编辑器') {
    const 桶类映射 = {
      空桶: '空',
      水桶: '水',
      岩浆桶: '浆',
      冰桶: '冰',
      血水桶: '血',
      药水桶: '药',
    };
    const 桶名称 = cell.关联物品.名称;
    let 桶字 = null;
    if (cell.关联物品 instanceof ports.types.药水桶) 桶字 = '药';
    else 桶字 = 桶类映射[cell.关联物品.constructor.name] || 桶类映射[桶名称];

    if (桶字) {
      Reflect.apply(ports.effects.getSetFont(ports.actor), undefined, [
        ports.ctx,
        Reflect.apply(ports.effects.getFonts(ports.actor), undefined, [ports.cellSize]).badge,
      ]);
      Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, '#FFFFFF']);
      Reflect.apply(ports.effects.getSetAlign(ports.actor), undefined, [ports.ctx, 'right', 'top']);
      Reflect.apply(ports.effects.getSetStroke(ports.actor), undefined, [ports.ctx, '#000000']);
      Reflect.apply(ports.effects.getSetLineWidth(ports.actor), undefined, [ports.ctx, 2]);
      const 标记X = 屏幕X + ports.cellSize - 2;
      const 标记Y = 屏幕Y + 2;
      ports.ctx.strokeText(桶字, 标记X, 标记Y);
      ports.ctx.fillText(桶字, 标记X, 标记Y);
    }
  }
}
export function drawCellMaterialBadge(ports, cell, frame) {
  const { 屏幕X, 屏幕Y, isRevealedTrap } = frame;
  const 物品材质 = cell.关联物品.材质;
  const 材质角标字符 = ports.data.材质角标映射[物品材质];
  const smallTextFont = Reflect.apply(ports.effects.getFonts(ports.actor), undefined, [
    ports.cellSize,
  ]).smallSans;
  Reflect.apply(ports.effects.getSetFont(ports.actor), undefined, [ports.ctx, smallTextFont]);
  if (
    材质角标字符 &&
    !isRevealedTrap &&
    cell.关联物品.是否正常物品 &&
    cell.关联物品.材质 !== ports.data.材质.普通
  ) {
    const 角标大小 = ports.cellSize * 0.25;
    const 角标X = 屏幕X + 5;
    const 角标Y = 屏幕Y - 1;

    Reflect.apply(ports.effects.getSetAlign(ports.actor), undefined, [ports.ctx, 'right', 'top']);
    ports.ctx.fillText(材质角标字符, 角标X, 角标Y);
  }
}
export function drawCellCounters(ports, cell, frame) {
  // Quantity and switch durability share text rendering, not eligibility or positioning.
  Reflect.apply(ports.effects.getSetLineWidth(ports.actor), undefined, [ports.ctx, 2]);
  Reflect.apply(ports.effects.getSetStroke(ports.actor), undefined, [ports.ctx, '#000000']);
  Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, '#fff']);

  if (frame.isFence) {
    // The stored threshold omits the final swing that removes the fence.
    const data = cell.关联物品.自定义数据;
    const left = Math.max(1, data.get('所需回合') + 1 - data.get('当前回合'));
    if (Number.isSafeInteger(left)) {
      const size = Math.max(10, Math.round(ports.cellSize * 0.4));
      Reflect.apply(ports.effects.getSetFont(ports.actor), undefined, [ports.ctx, `bold ${size}px sans-serif`]);
      drawCellCounter(ports, frame, () => left, 2);
    }
  } else if (cell.关联物品.堆叠数量 > 1) {
    drawCellCounter(ports, frame, () => cell.关联物品.堆叠数量, 4);
  }

  if (
    (cell.关联物品 instanceof ports.types.红蓝开关 || cell.关联物品 instanceof ports.types.绿紫开关) &&
    cell.关联物品.自定义数据.get('耐久') > 0
  ) {
    drawCellCounter(ports, frame, () => cell.关联物品.自定义数据.get('耐久'), 2);
  }
}
// Value is deliberately read after alignment; quantity and switch durability have different insets.
function drawCellCounter(ports, frame, readValue, inset) {
  const { 屏幕X, 屏幕Y } = frame;
  Reflect.apply(ports.effects.getSetAlign(ports.actor), undefined, [ports.ctx, 'right', 'bottom']);
  const text = readValue();
  const textX = 屏幕X + ports.cellSize - inset;
  const textY = 屏幕Y + ports.cellSize - inset;
  ports.ctx.strokeText(text, textX, textY);
  ports.ctx.fillText(text, textX, textY);
}
export function drawCellItemFlags(ports, cell, frame) {
  const { 屏幕X, 屏幕Y, isRevealedTrap } = frame;
  if (cell.关联物品.是否被丢弃) {
    Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, '#AAAAAA']);
    Reflect.apply(ports.effects.getSetAlign(ports.actor), undefined, [ports.ctx, 'right', 'top']);
    ports.ctx.fillText('丢', 屏幕X + ports.cellSize - 3, 屏幕Y + 3);
  }

  if (cell.关联物品 instanceof ports.types.隐形毒气陷阱 && isRevealedTrap) {
    Reflect.apply(ports.effects.getSetAlign(ports.actor), undefined, [ports.ctx, 'right', 'top']);
    Reflect.apply(ports.effects.getSetLineWidth(ports.actor), undefined, [ports.ctx, 2]);
    Reflect.apply(ports.effects.getSetStroke(ports.actor), undefined, [ports.ctx, '#000000']);
    Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, '#FFFFFF']);
    const id = cell.关联物品.自定义数据.get('关联陷阱ID')?.toString().slice(-3);
    ports.ctx.strokeText(id, 屏幕X + ports.cellSize - 3, 屏幕Y + 3);
    ports.ctx.fillText(id, 屏幕X + ports.cellSize - 3, 屏幕Y + 3);
  }
}
export function drawCellDurability(ports, cell, frame) {
  const { 屏幕X, 屏幕Y } = frame;
  if (
    (cell.关联物品 instanceof ports.types.火把 ||
      cell.关联物品 instanceof ports.types.护卫植物 ||
      cell.关联物品 instanceof ports.types.远射植物) &&
    cell.关联物品.自定义数据.has('耐久')
  ) {
    const 耐久百分比 = cell.关联物品.自定义数据.get('耐久') / cell.关联物品.自定义数据.get('原耐久');
    Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [ports.ctx, 'rgba(0,0,0,0.6)']);
    ports.ctx.fillRect(
      屏幕X + ports.cellSize * 0.1,
      屏幕Y + ports.cellSize * 0.85,
      ports.cellSize * 0.8,
      ports.cellSize * 0.1,
    );
    Reflect.apply(ports.effects.getSetFill(ports.actor), undefined, [
      ports.ctx,
      耐久百分比 > 0.5 ? '#4CAF50' : 耐久百分比 > 0.2 ? '#FFC107' : '#F44336',
    ]);
    ports.ctx.fillRect(
      屏幕X + ports.cellSize * 0.1,
      屏幕Y + ports.cellSize * 0.85,
      ports.cellSize * 0.8 * 耐久百分比,
      ports.cellSize * 0.1,
    );
  }
}
