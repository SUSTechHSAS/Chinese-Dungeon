/** Brush and flood fill paint idempotently; single-cell environment toggles are a separate policy. */
function applyTerrainAt(ports, x, y, background, environment) {
  if (environment) {
    ports.world.地牢[y][x].环境 = environment;
    if (ports.world.地牢[y][x].背景类型 === ports.data.单元格类型.墙壁) {
      ports.world.地牢[y][x].背景类型 = ports.data.单元格类型.房间;
    }
  } else {
    if (background === ports.data.单元格类型.墙壁)
      Reflect.apply(ports.effects.getResetCell(ports.actor), undefined, [x, y, false]);
    ports.world.地牢[y][x].背景类型 = background;
    ports.world.地牢[y][x].环境 = null;
  }
}

export function fillEditorTerrain(ports, x, y, selected) {
  if (x < 0 || x >= ports.world.地牢大小 || y < 0 || y >= ports.world.地牢大小) return;
  const originalBackground = ports.world.地牢[y][x].背景类型;
  const originalEnvironment = ports.world.地牢[y][x].环境;
  const background = selected.绘制类型;
  const environment = selected.绘制环境;
  if (environment) {
    if (originalEnvironment === environment) return;
  } else if (originalBackground === background && !originalEnvironment) return;

  Reflect.apply(ports.effects.getSaveHistory(ports.actor), undefined, []);
  const queue = [{ x, y }];
  const visited = new Set([`${x},${y}`]);
  while (queue.length > 0) {
    const current = queue.shift();
    applyTerrainAt(ports, current.x, current.y, background, environment);
    for (const { dx, dy } of [
      { dx: 0, dy: -1 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
    ]) {
      const nextX = current.x + dx;
      const nextY = current.y + dy;
      const key = `${nextX},${nextY}`;
      if (
        nextX >= 0 &&
        nextX < ports.world.地牢大小 &&
        nextY >= 0 &&
        nextY < ports.world.地牢大小 &&
        !visited.has(key)
      ) {
        if (
          ports.world.地牢[nextY][nextX].背景类型 === originalBackground &&
          ports.world.地牢[nextY][nextX].环境 === originalEnvironment
        ) {
          visited.add(key);
          queue.push({ x: nextX, y: nextY });
        }
      }
    }
  }
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
}

export function paintEditorBrush(ports, centerX, centerY) {
  if (!ports.editor.当前选中 || ports.editor.当前选中.类型 !== '背景') return;
  const radius = ports.editor.笔刷半径;
  const shape = ports.editor.笔刷形状;
  const selected = ports.editor.当前选中;
  const background = selected.绘制类型;
  const environment = selected.绘制环境;
  const left = centerX - radius + 1;
  const right = centerX + radius - 1;
  const top = centerY - radius + 1;
  const bottom = centerY + radius - 1;
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      if (x < 0 || x >= ports.world.地牢大小 || y < 0 || y >= ports.world.地牢大小) continue;
      let inside = false;
      if (shape === '圆形') {
        const dx = x - centerX;
        const dy = y - centerY;
        if (dx * dx + dy * dy < radius * radius) inside = true;
      } else inside = true;
      if (inside) applyTerrainAt(ports, x, y, background, environment);
    }
  }
}
