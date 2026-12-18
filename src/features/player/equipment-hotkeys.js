import { isPlayerContext } from './context.js';

export function useEquipmentHotkey(actor, hotkeyNumber, ports) {
  if (!isPlayerContext(actor)) throw new TypeError('Equipment hotkeys require an explicit player actor');
  const useEquippedSlot = ports?.useEquippedSlot;
  if (typeof useEquippedSlot !== 'function')
    throw new TypeError('Missing equipment-hotkey capability: useEquippedSlot');

  const page = ports.getEquipmentPage?.(actor) ?? actor.equipmentPage;
  const pageSize = actor.equipmentPageSize;
  return useEquippedSlot(actor, page * pageSize + hotkeyNumber);
}
