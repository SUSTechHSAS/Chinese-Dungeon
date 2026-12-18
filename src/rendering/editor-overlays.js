// Editor previews project coordinates only: they do not place or adopt entities.
function projectAxis(ports, coordinate, axis, offset) {
  const distance = coordinate - ports.camera[axis];
  return (offset === undefined ? distance : distance + offset) * ports.cellSize;
}

function drawSelectionRectangle(ports) {
  ports.ctx.save();
  ports.ctx.fillStyle = 'rgba(0, 150, 255, 0.3)';
  ports.ctx.strokeStyle = '#0096FF';
  ports.ctx.lineWidth = 2;
  const start = ports.editor.正在划区 ? ports.editor.划区起点 : ports.editor.复制起点;
  const startX = projectAxis(ports, start.x, 'x');
  const startY = projectAxis(ports, start.y, 'y');
  const currentX = projectAxis(ports, ports.actor.position.x, 'x');
  const currentY = projectAxis(ports, ports.actor.position.y, 'y');
  const x = Math.min(startX, currentX);
  const y = Math.min(startY, currentY);
  const width = Math.abs(startX - currentX) + ports.cellSize;
  const height = Math.abs(startY - currentY) + ports.cellSize;
  ports.ctx.fillRect(x, y, width, height);
  ports.ctx.strokeRect(x, y, width, height);
  ports.ctx.restore();
}

function drawClipboardPreview(ports) {
  ports.ctx.save();
  ports.ctx.globalAlpha = 0.6;
  // Width/height reads are observable even though drawing uses the entries.
  const { 宽度, 高度, 数据, 只包含实体 } = ports.clipboard;
  for (const entry of 数据) {
    const x = ports.actor.position.x + entry.相对X;
    const y = ports.actor.position.y + entry.相对Y;
    const screenX = projectAxis(ports, x, 'x');
    const screenY = projectAxis(ports, y, 'y');
    if (只包含实体) {
      ports.ctx.fillStyle = 'rgba(200, 200, 255, 0.4)';
      ports.ctx.fillRect(screenX, screenY, ports.cellSize, ports.cellSize);
    } else {
      const cell = ports.effects.getCloneCell(ports.actor)(entry.单元格克隆);
      cell.x = x;
      cell.y = y;
      Reflect.apply(ports.effects.getDrawCell(ports.actor), undefined, [cell]);
    }
  }
  ports.ctx.restore();
}

export function drawEditorSelection(ports) {
  if (
    (ports.editor.正在划区 || (ports.editor.正在复制选区 && ports.editor.当前选中?.名称 === '复制工具')) &&
    ports.mode === '地图编辑器'
  ) {
    drawSelectionRectangle(ports);
  } else if (ports.clipboard && ports.editor.当前选中?.名称 === '复制工具' && ports.mode === '地图编辑器') {
    drawClipboardPreview(ports);
  }
}

export function drawEditorSpawn(ports) {
  if (ports.mode === '地图编辑器' && ports.editor.模式 === '设置起点') {
    ports.ctx.save();
    ports.ctx.fillStyle = 'rgba(76, 175, 80, 0.5)';
    const x = projectAxis(ports, ports.actor.spawnPosition.x, 'x');
    const y = projectAxis(ports, ports.actor.spawnPosition.y, 'y');
    ports.ctx.fillRect(x, y, ports.cellSize, ports.cellSize);
    ports.ctx.restore();
  }
}

function drawDragCrosshair(ports) {
  ports.ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  const x = projectAxis(ports, ports.editor.拖拽当前坐标.x, 'x');
  const y = projectAxis(ports, ports.editor.拖拽当前坐标.y, 'y');
  ports.ctx.fillRect(x, 0, ports.cellSize, ports.canvas.height / ports.devicePixelRatio);
  ports.ctx.fillRect(0, y, ports.canvas.width / ports.devicePixelRatio, ports.cellSize);
}

function drawDragGhost(ports, entity) {
  ports.ctx.globalAlpha = 0.65;
  let x = projectAxis(ports, ports.editor.拖拽当前坐标.x, 'x', 0.5);
  let y = projectAxis(ports, ports.editor.拖拽当前坐标.y, 'y', 0.5);
  let icon, color, size;
  let drawable = true;
  if (entity instanceof ports.types.怪物) {
    icon = entity.图标;
    color = entity.颜色;
    size = ports.cellSize * (entity instanceof ports.types.巨人怪物 ? 1.8 : 0.8);
    // Keep both live type checks; a giant's anchor is not a normal cell center.
    if (entity instanceof ports.types.巨人怪物) {
      x = projectAxis(ports, ports.editor.拖拽当前坐标.x, 'x', 1);
      y = projectAxis(ports, ports.editor.拖拽当前坐标.y, 'y', 1);
    }
  } else if (entity instanceof ports.types.物品) {
    icon = entity.显示图标;
    color = entity.颜色表[entity.颜色索引];
    size = ports.cellSize * 0.8;
  } else {
    drawable = false;
  }
  if (drawable) ports.effects.getDrawIcon(ports.actor)(ports.ctx, icon, x, y, size, color);
  ports.ctx.globalAlpha = 1.0;
}

export function drawEditorDrag(ports) {
  if (ports.mode === '地图编辑器' && ports.editor.正在拖拽 && ports.editor.拖拽当前坐标) {
    ports.ctx.save();
    drawDragCrosshair(ports);
    const entity = ports.editor.拖拽对象;
    if (entity) drawDragGhost(ports, entity);
    ports.ctx.restore();
  }
}
