import { applyTerminalStyle, updateTerminalElements } from '../ui/terminal-presentation.js';
import { getWallCharacter } from '../features/rendering/terminal-glyphs.js';
import { getTerminalElement } from '../ui/terminal-elements.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    portsByRuntime.set(runtime, {
      game: { getTerminalMode: () => runtime.state.game.命令行模式开启 },
      data: {
        getTerminalIconMap: () => runtime.data.命令行图标映射,
        getOriginalIconMap: () => runtime.data.图标映射_原始,
        getWallCellType: () => runtime.data.单元格类型.墙壁,
      },
      render: {
        getIconTarget: () => runtime.state.render,
        setIconMap: (target, value) => {
          target.图标映射 = value;
        },
        getIconMap: () => runtime.state.render.图标映射,
        getStairTarget: () => runtime.state.render,
        setStairIcons: (target, value) => {
          target.楼梯图标 = value;
        },
      },
      dom: {
        getBody: () => runtime.platform.document.body,
        getBagButton: () => getTerminalElement(runtime.platform.document, '背包按钮'),
        getInteractButton: () => getTerminalElement(runtime.platform.document, '互动按钮'),
        getSettingsButton: () => getTerminalElement(runtime.platform.document, '设置按钮'),
        getHudToggleButton: () => getTerminalElement(runtime.platform.document, 'hudToggle'),
        getReplayTutorialButton: () => getTerminalElement(runtime.platform.document, '回放教程按钮'),
        getSkipTutorialButton: () => getTerminalElement(runtime.platform.document, '跳过教程按钮'),
        getUpButton: () => getTerminalElement(runtime.platform.document, 'upBtn'),
        getDownButton: () => getTerminalElement(runtime.platform.document, 'downBtn'),
        getLeftButton: () => getTerminalElement(runtime.platform.document, 'leftBtn'),
        getRightButton: () => getTerminalElement(runtime.platform.document, 'rightBtn'),
      },
      icons: { getIconHTML: () => runtime.rules.icons.getIconHTML },
      world: {
        getDungeon: () => runtime.state.world.地牢,
        getDungeonSize: () => runtime.state.world.地牢大小,
      },
      effects: {
        updateElements: () => runtime.rules.display.更新界面元素以适应风格,
        draw: () => runtime.rules.renderer.绘制,
        updateInventory: () => runtime.rules.inventory.更新背包显示,
        updateEquipment: () => runtime.rules.equipment.更新装备显示,
      },
    });
  }
  return portsByRuntime.get(runtime);
}

export function applyTerminalStyleWithRuntime(runtime) {
  return applyTerminalStyle(getPorts(runtime));
}

export function updateTerminalElementsWithRuntime(runtime) {
  return updateTerminalElements(getPorts(runtime));
}

export function getWallCharacterWithRuntime(runtime, cell, dungeon = getPorts(runtime).world.getDungeon()) {
  return getWallCharacter(cell, dungeon, getPorts(runtime));
}
