import { spendEnergy } from '../features/player/actor-resources.js';
import { updateWeaponCooldowns } from '../features/player/actor-cooldowns.js';
import { getLocalActor } from './actor-directory.js';

export function spendLocalPlayerEnergy(runtime, amount, isScroll = false) {
  return spendEnergy(getLocalActor(runtime), amount, isScroll, {
    getInfiniteEnergy: () => runtime.state.editor.调试无限能量,
    getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
    getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
    getNotify: () => runtime.rules.notifications.显示通知,
  });
}

export function updateLocalWeaponCooldowns(runtime) {
  return updateWeaponCooldowns(getLocalActor(runtime), {
    getTimeScrollType: () => runtime.types.时间卷轴,
    getGrapplingHookType: () => runtime.types.钩索,
    getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
  });
}
