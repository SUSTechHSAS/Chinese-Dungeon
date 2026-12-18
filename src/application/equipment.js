import { getLocalActor } from './actor-directory.js';
import { bindTargetSlot } from '../ui/items/target-indicator.js';
import { captureNetworkPlayerInput, isNativePlayerInputBlocked } from './network-player-lifecycle.js';
import { displayedEquipmentPage, requestNetworkEquipmentPage } from './network-equipment-page.js';

const localPorts = new WeakMap();

/** Equipment capabilities resolve lazily so a replaced rule or timeout is used on the next call. */
function equipmentEffects(runtime) {
  return {
    getNotify: () => runtime.rules.notifications.显示通知,
    getUpdateEquipment: () => runtime.rules.equipment.更新装备显示,
    getSwitchPage: () => runtime.rules.equipment.切换装备页,
    getUseEquippedSlot: () => runtime.rules.equipment.使用装备槽物品,
    getUnequipSlot: () => runtime.rules.equipment.卸下装备槽物品,
    getSetTimeout: () => runtime.platform.setTimeout,
  };
}

/**
 * Local compatibility assembly for the equipment bar. `dragging` is a transient runtime-local
 * gesture capability, while the configured page limit belongs to the explicit local actor.
 */
export function getLocalEquipmentPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const ensureInput = () => {
      const input = runtime.state.input;
      if (!Object.prototype.hasOwnProperty.call(input, '装备栏滑动中')) input.装备栏滑动中 = false;
      return input;
    };
    ensureInput();
    localPorts.set(runtime, {
      actor,
      bindTargetSlot: runtime.players ? bindTargetSlot : undefined,
      effects: equipmentEffects(runtime),
      get input() {
        return runtime.state.input;
      },
      get maxEquipmentPage() {
        return actor.equipmentPageLimit;
      },
      get displayedPage() {
        return displayedEquipmentPage(runtime, actor);
      },
      requestPage: (direction) => requestNetworkEquipmentPage(runtime, actor, direction),
      get dragging() {
        return ensureInput().装备栏滑动中;
      },
      set dragging(value) {
        ensureInput().装备栏滑动中 = value;
      },
      get window() {
        return runtime.platform.window;
      },
      get document() {
        return runtime.platform.document;
      },
      get dom() {
        return runtime.dom;
      },
      get types() {
        return runtime.types;
      },
      get network() {
        return runtime.state.network;
      },
      get authoritativeItems() {
        return runtime.session?.protocol?.enabled === true && runtime.state.network.联机模式;
      },
      get itemRequestsReady() {
        return runtime.session?.ready !== false || !runtime.state.network.联机模式;
      },
      isGestureInputBlocked: () => isNativePlayerInputBlocked(runtime),
      captureGestureInput() {
        const input = runtime.state.input,
          current = captureNetworkPlayerInput(runtime);
        return () => input === runtime.state.input && actor === getLocalActor(runtime) && current();
      },
      send: (event, payload) => runtime.session.send(event, payload),
    });
  }
  return localPorts.get(runtime);
}
