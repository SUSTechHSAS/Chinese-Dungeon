import { projectFloatingText } from '../features/rendering/floating-text.js';
import { appendFloatingText, getFloatingTextCanvas, getFloatingTextCanvasRect } from '../ui/floating-text.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    const ports = {
      settings: {
        showDamageText: () => runtime.state.game.游戏设置.显示伤害文本,
      },
      render: {
        getViewportOffsetX: () => runtime.state.render.视口偏移X,
        getViewportOffsetY: () => runtime.state.render.视口偏移Y,
        getCameraViewSize: () => runtime.state.render.相机显示边长,
        getCameraX: () => runtime.state.render.当前相机X,
        getCameraY: () => runtime.state.render.当前相机Y,
      },
      game: {
        getCellSize: () => runtime.state.game.单元格大小,
      },
      platform: {
        getDocument: () => runtime.platform.document,
      },
      dom: {
        onAnimationEnd: (element, callback) => runtime.dom.on(element, 'animationend', callback),
      },
    };
    ports.ui = {
      getCanvas: () => getFloatingTextCanvas(ports.platform),
      getCanvasRect: getFloatingTextCanvasRect,
    };
    portsByRuntime.set(runtime, ports);
  }
  return portsByRuntime.get(runtime);
}

export function showFloatingTextWithRuntime(runtime, content, x, y, color = '#ffffff') {
  if (runtime.headless === true) return;
  const ports = getPorts(runtime);
  const projection = projectFloatingText(ports, x, y);
  if (!projection) return;
  appendFloatingText(ports, content, projection, color);
}
