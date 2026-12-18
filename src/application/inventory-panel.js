import { requestNativeEquipmentToggle } from './network-equipment-intent.js';
import { openInGameSettings, toggleLogPanel } from '../features/inventory/panel-controls.js';
import { toggleInventoryPanel } from '../features/inventory/panel-toggle.js';
import { createInventoryPanelToggleView } from '../ui/inventory/panel-toggle-view.js';
import {
  getLogPanelElement,
  getLogToggleButton,
  getSettingsMenuElement,
} from '../ui/inventory/panel-controls.js';
import {
  equipmentButtonColor,
  presentInventoryEquipmentToggle,
  toggleEquipment,
} from '../ui/items/equipment-interaction.js';
import { runActorCraftingOperation, runLocalCraftingOperation } from './player-crafting.js';
import { isLocalPlayerItemActor } from './player-item-use.js';
import { getLocalActor } from './actor-directory.js';
import { offerItemToNearestTeammate } from './party.js';
import { claimGameSettingsMovementLock } from './settings-preferences.js';
import { createInventoryPanelInput } from './inventory-panel-input.js';

const portsByRuntime = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Inventory panel operation requires an explicit actor');
  const localActor = getLocalActor(runtime);
  if (actor !== localActor)
    throw new TypeError('Inventory panel only has the existing local-player capability');
  return localActor;
}

function resolveLocalActor(runtime, actor) {
  return actor === undefined ? getLocalActor(runtime) : actor;
}

function createPorts(runtime) {
  const localActor = getLocalActor(runtime);
  const assertActor = (actor) => {
    if (actor !== localActor) throw new TypeError('Inventory panel capability received a foreign actor');
  };
  let input;
  const view = createInventoryPanelToggleView({
    getDocument: () => runtime.platform.document,
    requestAnimationFrame: (callback) => input.requestAnimationFrame(callback),
  });
  input = createInventoryPanelInput(runtime, view);
  return {
    assertActor,
    isLogVisible(actor) {
      assertActor(actor);
      return runtime.state.ui.日志面板可见;
    },
    setLogVisible(actor, value) {
      assertActor(actor);
      runtime.state.ui.日志面板可见 = value;
    },
    getLogToggleButton(actor) {
      assertActor(actor);
      return getLogToggleButton(runtime.platform.document);
    },
    getLogPanel(actor) {
      assertActor(actor);
      return getLogPanelElement(runtime.platform.document);
    },
    isDeathScreenVisible(actor) {
      assertActor(actor);
      return runtime.state.ui.死亡界面已显示;
    },
    isAutoMoveInterruptible(actor) {
      assertActor(actor);
      return runtime.state.game.游戏设置.自动移动可打断;
    },
    isEditorMode(actor) {
      assertActor(actor);
      return runtime.state.game.游戏状态 === '地图编辑器';
    },
    stopAutoMove(actor) {
      assertActor(actor);
      return runtime.rules.automove.停止自动移动.call(void 0);
    },
    setBackpackVisible(actor, visible) {
      assertActor(actor);
      runtime.state.ui.界面可见性.背包 = visible;
    },
    updateFusionWindow(actor) {
      assertActor(actor);
      return runActorCraftingOperation(runtime, actor, 'updateFusionWindow');
    },
    refreshInventory(actor) {
      assertActor(actor);
      return runtime.rules.inventory.更新背包显示.call(void 0);
    },
    view,
    prepareInventoryInput(actor, visible, panel, fusionWindow) {
      assertActor(actor);
      return input.prepare(actor, visible, panel, fusionWindow);
    },
    settleInventoryInput(actor, visible) {
      assertActor(actor);
      return input.settle(actor, visible);
    },
    cancelInventoryInput(actor) {
      assertActor(actor);
      return input.cancel(actor);
    },
    getSettingsMenu(actor) {
      assertActor(actor);
      return getSettingsMenuElement(runtime.platform.document);
    },
    closeSettings(actor) {
      assertActor(actor);
      return Reflect.apply(runtime.rules.settings.关闭设置菜单, void 0, [actor]);
    },
    openSettings() {
      return Reflect.apply(runtime.rules.settings.打开设置窗口, void 0, []);
    },
    adjustMovement(actor, amount) {
      assertActor(actor);
      if (amount === 1 && claimGameSettingsMovementLock(runtime, actor)) return;
      actor.attributes.允许移动 += amount;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function toggleLogPanelWithRuntime(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  return toggleLogPanel(localActor, getPorts(runtime));
}

export function openInGameSettingsWithRuntime(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  return openInGameSettings(localActor, getPorts(runtime));
}

export function toggleInventoryWithRuntime(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  return toggleInventoryPanel(localActor, getPorts(runtime));
}

/** Legacy no-actor command compatibility is resolved only at the application boundary. */
export function toggleLocalInventoryWithRuntime(runtime) {
  return toggleInventoryWithRuntime(runtime, getLocalActor(runtime));
}

export function toggleLogPanelForRuntime(runtime, actor) {
  return toggleLogPanelWithRuntime(runtime, resolveLocalActor(runtime, actor));
}

export function openInGameSettingsForRuntime(runtime, actor) {
  return openInGameSettingsWithRuntime(runtime, resolveLocalActor(runtime, actor));
}

export function getInventoryPanelActorForRuntime(runtime) {
  return getLocalActor(runtime);
}

export function initializeInventoryPanelEventsWithRuntime(runtime) {
  const 容器 = runtime.platform.document.getElementById('背包物品栏');
  const 显示提示框 = (事件, 物品实例) => {
    const 提示框 = runtime.platform.document.getElementById('浮动提示框');
    提示框.innerHTML = 物品实例.获取提示().replace(/\n/g, '<br>');
    提示框.style.display = 'block';
    const 提示框宽度 = 提示框.offsetWidth;
    const 提示框高度 = 提示框.offsetHeight;
    const 视口宽度 = runtime.platform.window.innerWidth;
    const 视口高度 = runtime.platform.window.innerHeight;
    let left = 事件.pageX + 15;
    let top = 事件.pageY + 15;
    if (left + 提示框宽度 > 视口宽度 - 10) {
      left = 事件.pageX - 提示框宽度 - 15;
    }
    if (top + 提示框高度 > 视口高度 - 10) {
      top = 视口高度 - 提示框高度 - 10;
    }
    left = Math.max(5, Math.min(left, 视口宽度 - 提示框宽度 - 5));
    top = Math.max(5, Math.min(top, 视口高度 - 提示框高度 - 5));
    提示框.style.left = `${left}px`;
    提示框.style.top = `${top}px`;
  };
  const 隐藏提示框 = () => {
    runtime.platform.document.getElementById('浮动提示框').style.display = 'none';
  };
  const equipmentPresentation = {
    actor: getInventoryPanelActorForRuntime(runtime),
    isActorEquipment: (item) => isLocalPlayerItemActor(runtime, item),
    notify: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
    refreshEquipment: () => runtime.rules.equipment.更新装备显示.call(void 0),
    refreshInventory: () => runtime.rules.inventory.更新背包显示.call(void 0),
    animate: (element, item) => {
      const getTarget = () =>
        runtime.platform.document.getElementById(
          `装备槽${((item.装备槽位 - 1) % equipmentPresentation.actor.equipmentPageSize) + 1}`,
        );
      runtime.rules.effects.创建并播放物品移动动画.call(void 0, element, getTarget);
    },
    finishEquip: () => {
      if (
        typeof runtime.platform.optionalGlobal('gsap') === 'undefined' &&
        runtime.state.game.命令行模式开启
      ) {
        runtime.platform.setTimeout.call(void 0, runtime.rules.equipment.更新装备显示, 260);
      } else {
        runtime.rules.equipment.更新装备显示.call(void 0);
      }
    },
  };
  runtime.dom.on(容器, 'click', (事件) => {
    const 物品条目 = 事件.target.closest('.物品条目');
    if (!物品条目) return;
    const 物品实例 = 物品条目.__物品实例;
    if (!物品实例) return;
    const 目标按钮 = 事件.target.closest('button');
    const 目标链接 = 事件.target.closest('a');
    if (runtime.state.game.命令行模式开启 && 目标链接) {
      事件.preventDefault();
      事件.stopPropagation();
      const 动作 = 目标链接.dataset.action;
      switch (动作) {
        case 'equip':
          if (runtime.state.network.联机模式) {
            if (requestNativeEquipmentToggle(runtime, 物品实例, 目标链接) !== null) return;
            runtime.session.send('playerAction', {
              type: 'equip',
              id: 物品实例.唯一标识.toString(),
            });
            return;
          }
          toggleEquipment(
            物品实例,
            equipmentPresentation.notify,
            undefined,
            equipmentPresentation.actor,
            equipmentPresentation.isActorEquipment,
          );
          runtime.rules.equipment.更新装备显示.call(void 0);
          break;
        case 'drop':
          runtime.rules.inventory.处理丢弃物品.call(void 0, 物品实例.唯一标识);
          break;
        case 'use':
          runtime.rules.inventory.使用背包物品.call(void 0, 物品实例.唯一标识);
          break;
        case 'fuse':
          runLocalCraftingOperation(runtime, 'addToFusion', 物品实例, 物品条目);
          break;
      }
      runtime.rules.inventory.更新背包显示.call(void 0);
      隐藏提示框();
      return;
    }
    if (目标按钮) {
      事件.stopPropagation();
      if (目标按钮.classList.contains('装备按钮')) {
        if (runtime.state.network.联机模式) {
          if (requestNativeEquipmentToggle(runtime, 物品实例, 目标按钮) !== null) return;
          runtime.session.send('playerAction', { type: 'equip', id: 物品实例.唯一标识.toString() });
          return;
        }
        presentInventoryEquipmentToggle(物品实例, 物品条目, equipmentPresentation);
        目标按钮.style.background = equipmentButtonColor(物品实例.已装备);
        隐藏提示框();
      } else if (目标按钮.classList.contains('丢弃按钮')) {
        runtime.rules.inventory.处理丢弃物品.call(void 0, 物品实例.唯一标识);
      } else if (目标按钮.classList.contains('使用按钮')) {
        runtime.rules.inventory.使用背包物品.call(void 0, 物品实例.唯一标识);
      } else if (目标按钮.classList.contains('上屏按钮')) {
        runLocalCraftingOperation(runtime, 'addToFusion', 物品实例, 物品条目);
      }
    } else {
      const 当前是否已激活 = 物品条目.classList.contains('active');
      runtime.platform.document
        .querySelectorAll('.物品容器 .物品条目.active')
        .forEach((el) => el.classList.remove('active'));
      if (!当前是否已激活) {
        物品条目.classList.add('active');
        显示提示框(事件, 物品实例);
      } else {
        隐藏提示框();
      }
    }
  });
  runtime.dom.on(容器, 'contextmenu', (e) => {
    if (runtime.state.game.命令行模式开启 || runtime.state.game.游戏状态 === '地图编辑器') {
      e.preventDefault();
      return;
    }
    const 物品条目 = e.target.closest('.物品条目');
    if (!物品条目) return;
    e.preventDefault();
    const 物品实例 = 物品条目.__物品实例;
    if (!物品实例) return;
    if (e.altKey && offerItemToNearestTeammate(runtime, 物品实例)) return;
    if (runtime.state.network.联机模式) {
      const button = 物品条目.querySelector('.装备按钮') ?? 物品条目.querySelector('a[data-action="equip"]');
      if (requestNativeEquipmentToggle(runtime, 物品实例, button) !== null) return;
      runtime.session.send('playerAction', { type: 'equip', id: 物品实例.唯一标识.toString() });
      return;
    }
    presentInventoryEquipmentToggle(物品实例, 物品条目, equipmentPresentation, '槽位已满！');
    const 装备按钮 = 物品条目.querySelector('.装备按钮');
    if (装备按钮) {
      装备按钮.style.background = equipmentButtonColor(物品实例.已装备);
    }
  });
  runtime.dom.on(容器, 'mouseover', (事件) => {
    if (runtime.state.game.命令行模式开启 || 事件.target.closest('button')) return;
    const 物品条目 = 事件.target.closest('.物品条目');
    if (物品条目 && !物品条目.classList.contains('active')) {
      const 物品实例 = 物品条目.__物品实例;
      if (物品实例) {
        显示提示框(事件, 物品实例);
      }
    }
  });
  runtime.dom.on(容器, 'mouseout', (事件) => {
    if (runtime.state.game.命令行模式开启) return;
    const 物品条目 = 事件.target.closest('.物品条目');
    if (物品条目 && !物品条目.classList.contains('active')) {
      隐藏提示框();
    }
  });
  runtime.state.game.已初始化--;
}
