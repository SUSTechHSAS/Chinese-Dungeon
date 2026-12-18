import { readCanvasRect } from '../rendering/canvas-rect-batch.js';

export function updateTrackedDomEffects(ports) {
  const render = ports.render;
  const active = render.活动DOM特效;
  if (!active.length) return;
  const rect = readCanvasRect(ports.canvas);
  const size = ports.game.单元格大小;
  const cameraX = render.当前相机X;
  const cameraY = render.当前相机Y;
  const body = ports.document.body;
  let kept = 0;
  for (let index = 0; index < active.length; index++) {
    const item = active[index];
    if (ports.isEffectVisible?.(item.worldX, item.worldY) === false) {
      item.element.remove();
      continue;
    }
    if (!body.contains(item.element)) continue;
    // Visibility can change while stationary, but the cell needs no new layout in that case.
    const left = (item.worldX - cameraX) * size + rect.left;
    const top = (item.worldY - cameraY) * size + rect.top;
    if (item.left !== left) {
      item.element.style.left = `${left}px`;
      item.left = left;
    }
    if (item.top !== top) {
      item.element.style.top = `${top}px`;
      item.top = top;
    }
    if (kept !== index) active[kept] = item;
    kept++;
  }
  if (kept !== active.length) active.length = kept;
}

export function renderExplosionRanges(ports) {
  if (ports.ui.待显示爆炸范围.length > 0) {
    const canvasRect = readCanvasRect(ports.canvas);

    const wave = new Set();
    ports.ui.待显示爆炸范围.forEach((explosionData) => {
      if (explosionData && explosionData.爆炸范围.length > 0) {
        const container = ports.document.getElementById('effectsContainer');
        explosionData.爆炸范围.forEach(({ x, y, 距离 }) => {
          if (ports.isEffectVisible?.(x, y) === false) return;
          const screenX = (x - ports.render.当前相机X) * ports.game.单元格大小;
          const screenY = (y - ports.render.当前相机Y) * ports.game.单元格大小;
          if (
            screenX + ports.game.单元格大小 < 0 ||
            screenX > canvasRect.width ||
            screenY + ports.game.单元格大小 < 0 ||
            screenY > canvasRect.height
          ) {
            return;
          }
          const effect = ports.document.createElement('div');
          if (ports.game.命令行模式开启) {
            effect.textContent = ['@', 'O', 'o', '*', '.'][Math.min(距离, 4)];
            effect.style.cssText = `
                            position: absolute; left: ${screenX + canvasRect.left}px; top: ${screenY + canvasRect.top}px;
                            width: ${ports.game.单元格大小}px; height: ${ports.game.单元格大小}px; color: #FFD700;
                            font-family: 'Courier New', monospace; font-size: ${ports.game.单元格大小}px; line-height: ${ports.game.单元格大小}px;
                            text-align: center; pointer-events: none; z-index: 999;
                            opacity: 1; transition: opacity ${0.4 + (距离 / explosionData.范围) * 0.1}s;
                        `;
          } else {
            effect.style.cssText = `
                            position: absolute; left: ${screenX + canvasRect.left}px; top: ${screenY + canvasRect.top}px;
                            width: ${ports.game.单元格大小}px; height: ${ports.game.单元格大小}px; background: ${ports.getExplosionColorRule().call(void 0, 距离, explosionData.范围)};
                            opacity: 0.7; animation: 爆炸闪烁 ${0.4 + (距离 / explosionData.范围) * 0.1}s;
                            pointer-events: none; z-index: 999;
                        `;
          }

          container.appendChild(effect);
          ports.render.活动DOM特效.push({
            element: effect,
            worldX: x,
            worldY: y,
            left: screenX + canvasRect.left,
            top: screenY + canvasRect.top,
          });
          wave.add(effect);
        });
      }
    });

    // The whole frame's explosion cells end together, regardless of their individual flash curves.
    if (wave.size)
      ports.schedule(() => {
        for (const element of wave) element.remove();
        ports.render.活动DOM特效 = ports.render.活动DOM特效.filter((item) => !wave.has(item.element));
      }, 500);
    ports.ui.待显示爆炸范围 = [];
  }
}
