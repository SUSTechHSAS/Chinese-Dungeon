import { getLocalActor } from './actor-directory.js';
import { hasNativePlayerAuthority } from './network-player-lifecycle.js';
import { EQUIPMENT_STATE_CAPABILITY } from '../features/network/action-parity.js';

/** Native UI requests an outcome, not a toggle evaluated later against a different state. */
export function requestNativeEquipmentState(runtime, item, equipped) {
  const session = runtime.session;
  if (
    runtime.state.network?.联机模式 !== true ||
    (session?.protocol?.enabled !== true && !hasNativePlayerAuthority(runtime))
  )
    return null;
  if (
    session?.protocol?.enabled !== true ||
    session.ready === false ||
    session.transport?.connected === false ||
    typeof equipped !== 'boolean'
  )
    return false;
  const actor = getLocalActor(runtime),
    id = item?.唯一标识;
  if (id == null || !(actor.attributes.当前生命值 > 0) || actor.inventory.get(id) !== item) return false;
  if (session.hasCapability?.(EQUIPMENT_STATE_CAPABILITY) !== true) {
    runtime.rules.notifications?.显示通知?.call(
      void 0,
      '当前服务器不支持确定装备状态，请更新服务器后重新连接。',
      '警告',
    );
    return false;
  }
  return session.send('playerAction', { type: 'equip', id: String(id), equipped }) !== false;
}

/** Prefer the displayed button's action when a private state update races its old DOM. */
export function requestNativeEquipmentToggle(runtime, item, element) {
  if (runtime.state.network?.联机模式 !== true) return null;
  const displayed = element?.dataset?.equipmentState;
  const label = element?.textContent ?? '';
  const equipped =
    displayed === 'equipped'
      ? false
      : displayed === 'unequipped'
        ? true
        : /卸下|取消装备/.test(label)
          ? false
          : !item?.已装备;
  return requestNativeEquipmentState(runtime, item, equipped);
}
