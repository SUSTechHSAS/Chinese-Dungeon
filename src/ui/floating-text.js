export function getFloatingTextCanvas(platform) {
  return platform.getDocument().getElementById('dungeonCanvas');
}

export function getFloatingTextCanvasRect(canvas) {
  return readCanvasRect(canvas);
}

export function appendFloatingText(ports, content, projection, color) {
  const element = ports.platform.getDocument().createElement('div');
  element.className = '浮动文字';
  element.textContent = content;
  element.style.left = `${projection.screenX}px`;
  element.style.top = `${projection.screenY}px`;
  element.style.color = color;

  ports.platform.getDocument().body.appendChild(element);

  ports.dom.onAnimationEnd(element, () => {
    element.remove();
  });
}
import { readCanvasRect } from './rendering/canvas-rect-batch.js';
