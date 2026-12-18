import { toggleAnimationMode, toggleTextMode } from '../ui/display-modes.js';
import { createDisplayModeElementPorts } from '../ui/display-mode-elements.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    portsByRuntime.set(runtime, {
      game: {
        getTextMode: () => runtime.state.game.游戏设置.文本模式,
        setChineseMode: (value) => {
          runtime.state.game.中文模式 = value;
        },
        getChineseMode: () => runtime.state.game.中文模式,
        getGameState: () => runtime.state.game.游戏状态,
      },
      data: {
        getChineseIcons: () => runtime.data.中文对照图标映射,
        getOriginalIcons: () => runtime.data.图标映射_原始,
      },
      render: {
        getIconMap: () => runtime.state.render.图标映射,
        setIconMap: (value) => {
          runtime.state.render.图标映射 = value;
        },
        setStairIcons: (value) => {
          runtime.state.render.楼梯图标 = value;
        },
        getAnimationMode: () => runtime.state.render.切换动画,
        setAnimationMode: (value) => {
          runtime.state.render.切换动画 = value;
        },
      },
      dom: createDisplayModeElementPorts(() => runtime.platform.document),
      icons: { getIconHTML: () => runtime.rules.icons.getIconHTML },
      effects: {
        updateInventory: () => runtime.rules.inventory.更新背包显示,
        updateEquipment: () => runtime.rules.equipment.更新装备显示,
        updateEditorQuickAccess: () => runtime.rules.editor.更新编辑器快速访问栏,
        draw: () => runtime.rules.renderer.绘制,
      },
    });
  }
  return portsByRuntime.get(runtime);
}

export function toggleTextModeWithRuntime(runtime) {
  return toggleTextMode(getPorts(runtime));
}

export function toggleAnimationModeWithRuntime(runtime) {
  return toggleAnimationMode(getPorts(runtime));
}

export function initializeOriginalIconMapWithRuntime(runtime) {
  return { ...runtime.state.render.图标映射 };
}
