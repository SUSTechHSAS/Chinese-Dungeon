import { resolveItemDomain } from '../features/items/ownership.js';
import {
  closePetManagement as closeManagementView,
  refreshPetSkills as refreshSkillView,
} from '../ui/pets/management-view.js';
import { getLocalActor } from './actor-directory.js';

const localViews = new WeakMap();

/** The local window is one local view, not a remote-player panel factory. */
export function getLocalPetViewContext(runtime) {
  if (!localViews.has(runtime)) {
    localViews.set(runtime, {
      actor: getLocalActor(runtime),
      ports: {
        get document() {
          return runtime.platform.document;
        },
        get events() {
          return runtime.dom;
        },
        get types() {
          return runtime.types;
        },
        get inventoryVisible() {
          return runtime.state.ui.界面可见性.背包;
        },
        panel: {
          get current() {
            return runtime.platform.window.宠物管理窗口;
          },
          set current(value) {
            runtime.platform.window.宠物管理窗口 = value;
          },
        },
        effects: {
          getAction: (_actor, pet, name) => pet[name],
          getItemName: (_actor, item) => item.获取名称,
          getToggleInventory: () => runtime.rules.inventory.切换背包显示,
          getNotify: () => runtime.rules.notifications.显示通知,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
          getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
          getSchedule: () => runtime.platform.setTimeout,
        },
      },
    });
  }
  return localViews.get(runtime);
}

export function resolvePetViewContext(pet, runtime) {
  return resolveItemDomain(pet, 'petView', () => getLocalPetViewContext(runtime));
}

/** The deployment domain selects this effect only when it needs to close a panel. */
export function closePetManagement(runtime, actor, pet) {
  const context = resolvePetViewContext(pet, runtime);
  if (context.actor !== actor) throw new TypeError('Pet management view belongs to another actor');
  return closeManagementView(pet, context);
}

export function refreshPetSkills(runtime, actor, pet) {
  const context = resolvePetViewContext(pet, runtime);
  if (context.actor !== actor) throw new TypeError('Pet management view belongs to another actor');
  return refreshSkillView(pet, context);
}
