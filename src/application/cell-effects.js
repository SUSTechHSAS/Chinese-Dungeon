import { scheduleCellEffect } from '../features/effects/cell-effects.js';
import { renderCellEffect } from '../ui/effects/cell-effects.js';
import { recordWorldGridEffect } from './world-visual-events.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    input: {
      isLongPressMoving: () => runtime.state.input.长按移动,
    },
    viewport: {
      get offsetX() {
        return runtime.state.render.视口偏移X;
      },
      get offsetY() {
        return runtime.state.render.视口偏移Y;
      },
      get size() {
        return runtime.state.render.相机显示边长;
      },
    },
    camera: {
      get x() {
        return runtime.state.render.当前相机X;
      },
      get y() {
        return runtime.state.render.当前相机Y;
      },
      lock() {
        runtime.state.render.相机锁定 = true;
      },
    },
    get queue() {
      return runtime.state.render.待显示格子特效队列;
    },
    get canvas() {
      return runtime.view.canvas;
    },
    get document() {
      return runtime.platform.document;
    },
    get cellSize() {
      return runtime.state.game.单元格大小;
    },
    get commandLine() {
      return runtime.state.game.命令行模式开启;
    },
    get colors() {
      return {
        toRgba: (...args) => runtime.rules.colors.hexToRgba.call(void 0, ...args),
      };
    },
    get activeEffects() {
      return runtime.state.render.活动DOM特效;
    },
    isEffectVisible: (x, y) => isLocalDungeonCellVisible(runtime, x, y),
    schedule(callback, delay) {
      return runtime.platform.setTimeout.call(void 0, callback, delay);
    },
    removeActive(elements) {
      const effects = runtime.state.render.活动DOM特效;
      if (elements.length === 1) {
        const [element] = elements;
        const index = effects.findIndex((item) => item.element === element);
        if (index >= 0) effects.splice(index, 1);
      } else {
        const removed = new Set(elements);
        runtime.state.render.活动DOM特效 = effects.filter((item) => !removed.has(item.element));
      }
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function scheduleCellEffectWithRuntime(runtime, path, color, interval) {
  recordWorldGridEffect(runtime, path, color, interval);
  if (runtime.headless === true) return;
  return scheduleCellEffect(getPorts(runtime), path, color, interval);
}

export function renderCellEffectWithRuntime(runtime, path, color, interval) {
  if (runtime.headless === true) {
    recordWorldGridEffect(runtime, path, color, interval);
    return;
  }
  return renderCellEffect(getPorts(runtime), path, color, interval);
}
