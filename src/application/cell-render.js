import { registerCellViewMethods, createCellViewDispatcher } from '../rendering/cell-methods.js';
import { drawCell, cellItemColor } from '../rendering/cell-view.js';
import { drawCellItem } from '../rendering/cell-item.js';
import { getLocalActor } from './actor-directory.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';
import { isLocalFenceInteractionTarget } from './fences.js';

const cache = new WeakMap();
/** Register exact view methods, never ownership of a shared cell. */
export function registerCellViewType(Type) {
  return registerCellViewMethods(Type, {
    绘制: drawCell,
    绘制物品: drawCellItem,
    获取物品颜色: cellItemColor,
  });
}
export function getLocalCellRenderPorts(runtime) {
  if (!cache.has(runtime)) {
    const ports = {
      actor: getLocalActor(runtime),
      camera: {
        get x() {
          return runtime.state.render.当前相机X;
        },
        get y() {
          return runtime.state.render.当前相机Y;
        },
      },
      get world() {
        return runtime.state.world;
      },
      get data() {
        return runtime.data;
      },
      get types() {
        return runtime.types;
      },
      isFence: (item) => isLocalFenceInteractionTarget(runtime, item),
      get ctx() {
        return runtime.view.ctx;
      },
      get icons() {
        return runtime.state.render.图标映射;
      },
      get cellSize() {
        return runtime.state.game.单元格大小;
      },
      get mode() {
        return runtime.state.game.游戏状态;
      },
      get options() {
        return runtime.state.game.游戏设置;
      },
      get terminal() {
        return runtime.state.game.命令行模式开启;
      },
      effects: {
        getFonts: () => runtime.rules.canvas.获取字体预设,
        getSetAlign: () => runtime.rules.canvas.setAlign,
        getSetFill: () => runtime.rules.canvas.setFill,
        getSetFont: () => runtime.rules.canvas.setFont,
        getSetStroke: () => runtime.rules.canvas.setStroke,
        getSetLineWidth: () => runtime.rules.canvas.setLineWidth,
        getSetShadow: () => runtime.rules.canvas.setShadow,
        getSyncContext: () => runtime.rules.canvas.同步Ctx缓存到真实值,
        getIsLit: () => runtime.rules.lighting.是否在光源范围内,
        getWallCharacter: () => runtime.rules.display.获取墙壁字符,
        getDrawIcon: () => runtime.rules.icons.drawIcon,
      },
    };
    // Only the local compatibility adapter permits unreviewed legacy overrides.
    const dispatch = createCellViewDispatcher(ports, (fn, cell, args) => Reflect.apply(fn, cell, args));
    ports.effects.getCellMethod = () => dispatch;
    cache.set(runtime, ports);
  }
  return cache.get(runtime);
}
export function drawLocalCell(runtime, cell) {
  return drawCell(getLocalCellRenderPorts(runtime), cell);
}
export function drawLocalCellItem(runtime, cell, x, y) {
  // Direct item redraws can bypass the terrain pass, which normally owns the fog test.
  if (Object.hasOwn(runtime.state.world, '地牢') && runtime.state.world.地牢?.[cell.y]?.[cell.x] === cell &&
      !isLocalDungeonCellVisible(runtime, cell.x, cell.y)) return;
  return drawCellItem(getLocalCellRenderPorts(runtime), cell, x, y);
}
export function localCellItemColor(runtime, cell) {
  return cellItemColor(getLocalCellRenderPorts(runtime), cell);
}
