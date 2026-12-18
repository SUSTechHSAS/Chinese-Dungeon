import { readCanvasRect } from '../rendering/canvas-rect-batch.js';

const DEFAULT_COLOR = 'FF0000';
const DEFAULT_INTERVAL = 100;

function isVisible(node, viewport) {
  return (
    node.x >= viewport.offsetX &&
    node.x < viewport.offsetX + viewport.size &&
    node.y >= viewport.offsetY &&
    node.y < viewport.offsetY + viewport.size
  );
}

function commandLineStyle(ports, left, top, color) {
  return `
                position: absolute;
                left: ${left}px;
                top: ${top}px;
                width: ${ports.cellSize}px;
                height: ${ports.cellSize}px;
                color: #${color};
                font-family: 'Courier New', monospace;
                font-size: ${ports.cellSize}px;
                line-height: ${ports.cellSize}px;
                text-align: center;
                opacity: 0.7;
                pointer-events: none;
                z-index: 998;
                transition: opacity 0.2s linear;
            `;
}

function graphicalStyle(ports, left, top, color) {
  return `
			position: absolute;
			left: ${left}px;
			top: ${top}px;
			width: ${ports.cellSize}px;
			height: ${ports.cellSize}px;
			background: radial-gradient(circle,
			    ${ports.colors.toRgba(color, 0)} 0%,
			    ${ports.colors.toRgba(color, 0.3)} 70%,
			    transparent 100%
			);
			opacity: 0.7;
			pointer-events: none;
			z-index: 998;
			
			        `;
}

export function renderCellEffect(ports, path, color = DEFAULT_COLOR, interval = DEFAULT_INTERVAL) {
  const rect = readCanvasRect(ports.canvas);
  const container = ports.document.getElementById('effectsContainer');
  // A simultaneous wave shares its expiration. A travelling path keeps every original deadline.
  const wave = interval === 0 ? [] : null;
  const expire = (elements, delay) => {
    const remove = () => {
      for (const element of elements) element.remove();
      ports.removeActive(elements);
    };
    if (ports.commandLine) {
      ports.schedule(() => {
        for (const element of elements) element.style.opacity = '0';
        ports.schedule(remove, 200);
      }, 100 + delay);
    } else ports.schedule(remove, 200 + delay);
  };
  path.forEach((node, index) => {
    if (!isVisible(node, ports.viewport)) return;
    if (ports.isEffectVisible?.(node.x, node.y) === false) return;
    const element = ports.document.createElement('div');
    const left = (node.x - ports.camera.x) * ports.cellSize + rect.left;
    const top = (node.y - ports.camera.y) * ports.cellSize + rect.top;
    if (ports.commandLine) {
      element.textContent = '▓';
      element.style.cssText = commandLineStyle(ports, left, top, color);
    } else {
      element.className = '攻击路径特效';
      element.style.cssText = graphicalStyle(ports, left, top, color);
    }
    const effectData = { element, worldX: node.x, worldY: node.y, left, top };
    container.appendChild(element);
    ports.activeEffects.push(effectData);
    if (wave) wave.push(element);
    else expire([element], index * interval);
  });
  if (wave?.length) expire(wave, 0);
}
