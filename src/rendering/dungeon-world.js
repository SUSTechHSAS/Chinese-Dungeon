export function prepareDungeonFrame(ports) {
  const 缓冲区域 = 1;
  const 起始X = Math.max(0, Math.floor(ports.camera.x - 缓冲区域));
  const 结束X = Math.min(ports.world.地牢大小, 起始X + ports.camera.size + 缓冲区域 * 2);
  const 起始Y = Math.max(0, Math.floor(ports.camera.y - 缓冲区域));
  const 结束Y = Math.min(ports.world.地牢大小, 起始Y + ports.camera.size + 缓冲区域 * 2);
  const 清理X = (起始X - ports.camera.x) * ports.cellSize - ports.cellSize;
  const 清理Y = (起始Y - ports.camera.y) * ports.cellSize - ports.cellSize;
  const 清理宽 = (结束X - 起始X + 2) * ports.cellSize;
  const 清理高 = (结束Y - 起始Y + 2) * ports.cellSize;
  ports.ctx.clearRect(清理X, 清理Y, 清理宽, 清理高);

  const 小数偏移X = (ports.camera.x % 1) * ports.cellSize;
  const 小数偏移Y = (ports.camera.y % 1) * ports.cellSize;
  const 文本框列表 = [];
  return { 缓冲区域, 起始X, 结束X, 起始Y, 结束Y, 文本框列表 };
}

export function drawDungeonGrid(ports, frame) {
  const { 起始X, 结束X, 起始Y, 结束Y, 文本框列表 } = frame;
  Reflect.apply(ports.effects.getSyncContext(ports.actor), undefined, [ports.ctx]);
  // The dungeon and the text-box type are read once per frame, not per cell (bugfix audit
  // draw-grid-reads).
  const 地牢 = ports.world.地牢;
  const previewCells = ports.previewCells;
  const size = previewCells ? ports.world.地牢大小 : 0;
  const TextBox = ports.types.文本展示框;
  if (地牢.length > 0) {
    for (let y = 起始Y; y < 结束Y; y++) {
      const row = 地牢[y];
      if (!row) continue;
      for (let x = 起始X; x < 结束X; x++) {
        const 单元格 = previewCells?.get(y * size + x) ?? row[x];
        if (!单元格) continue;
        try {
          Reflect.apply(ports.effects.getDrawCell(ports.actor), undefined, [单元格]);
        } catch (e) {}
        if (单元格.关联物品 instanceof TextBox) {
          文本框列表.push(单元格.关联物品);
        }
      }
    }
  }
  ports.ctx.font = `${ports.cellSize * 0.5}px Arial`;
  ports.ctx.fillStyle = '#00FFFF';
  ports.ctx.textAlign = 'right';
  ports.ctx.textBaseline = 'top';
  if (ports.developer) {
    for (let y = 起始Y; y < 结束Y; y++) {
      for (let x = 起始X; x < 结束X; x++) {
        if (ports.world.地牢.length > 0 && ports.world.地牢[y]?.[x]) {
          if (ports.effects.getIsCellVisible &&
              !Reflect.apply(ports.effects.getIsCellVisible(ports.actor), undefined, [x, y])) continue;
          // v1535 read the global 单元格 class here (the loop's cell is out of scope), so the
          // developer overlay never labelled any cell (bugfix audit developer-cell-labels).
          const typeString = Reflect.apply(ports.effects.getCellTypeName(ports.actor), undefined, [
            ports.world.地牢[y][x].类型,
          ]);
          if (typeString) {
            const 屏幕X = (x - ports.camera.x) * ports.cellSize;
            const 屏幕Y = (y - ports.camera.y) * ports.cellSize;

            ports.ctx.fillText(typeString, 屏幕X + ports.cellSize - 2, 屏幕Y + 2);
          }
        }
      }
    }
  }
}

export function drawDungeonVignette(ports) {
  const 玩家动画 = ports.playerAnimation;
  let 玩家绘制X = ports.actor.position.x;
  let 玩家绘制Y = ports.actor.position.y;

  if (玩家动画.正在动画 || 玩家动画.等待移动确认) {
    玩家绘制X = 玩家动画.视觉X;
    玩家绘制Y = 玩家动画.视觉Y;
  }
  const 玩家屏幕X = (玩家绘制X - ports.camera.x + 0.5) * ports.cellSize;
  const 玩家屏幕Y = (玩家绘制Y - ports.camera.y + 0.5) * ports.cellSize;
  const 视野半径像素 = (ports.camera.size - 3) * ports.cellSize;
  const 光源渐变 = ports.ctx.createRadialGradient(
    玩家屏幕X,
    玩家屏幕Y,
    ports.cellSize * 1.5,
    玩家屏幕X,
    玩家屏幕Y,
    视野半径像素,
  );

  const 时间因子 = ports.clock.now() / 500;
  const 闪烁 = Math.sin(时间因子) * 0.03;

  光源渐变.addColorStop(0, 'rgba(0, 0, 0, 0)');
  光源渐变.addColorStop(0.8, `rgba(0, 0, 0, ${0.4 + 闪烁})`);
  光源渐变.addColorStop(1, 'rgba(0, 0, 0, 0.8)');

  if (
    (ports.mode === '游戏中' || ports.mode === '图鉴' || ports.mode === '编辑器游玩') &&
    ports.options.画面增强
  ) {
    ports.ctx.fillStyle = 光源渐变;
    ports.ctx.fillRect(0, 0, ports.canvas.width, ports.canvas.height);

    Reflect.apply(ports.effects.getSyncContext(ports.actor), undefined, [ports.ctx]);
  }
  return { x: 玩家屏幕X, y: 玩家屏幕Y };
}

export function drawDungeonTextBoxes(ports, 文本框列表) {
  文本框列表.forEach((文本框) => {
    if (
      ports.effects.getIsCellVisible &&
      !Reflect.apply(ports.effects.getIsCellVisible(ports.actor), undefined, [文本框.x, 文本框.y])
    )
      return;
    const 内容 = 文本框.自定义数据.get('内容');
    const 字体大小 = 文本框.自定义数据.get('字体大小');
    const 颜色 = 文本框.自定义数据.get('颜色');
    const 屏幕X = (文本框.x - ports.camera.x) * ports.cellSize;
    const 屏幕Y = (文本框.y - ports.camera.y + 0.5) * ports.cellSize;

    ports.ctx.save();
    ports.ctx.font = `${字体大小}px "HarmonyOS Sans SC", "MiSans", system-ui, "Microsoft YaHei", sans-serif`;
    ports.ctx.fillStyle = 颜色;
    ports.ctx.textAlign = 'left';
    ports.ctx.textBaseline = 'middle';
    ports.ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ports.ctx.shadowBlur = 3;
    ports.ctx.shadowOffsetX = 1;
    ports.ctx.shadowOffsetY = 1;
    ports.ctx.fillText(内容, 屏幕X, 屏幕Y);
    ports.ctx.restore();
  });
}
