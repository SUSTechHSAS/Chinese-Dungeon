import { useEquipmentHotkey } from '../features/player/equipment-hotkeys.js';
import { getLocalActor } from './actor-directory.js';
import { displayedEquipmentPage } from './network-equipment-page.js';

/** Select the live rule and legacy receiver before reading the actor's equipment page. */
export function useLocalEquipmentHotkey(runtime, hotkeyNumber) {
  const selectedRule = runtime.rules.equipment.使用装备槽物品;
  const receiver = runtime.compat.thisValue(undefined);
  const actor = getLocalActor(runtime);

  return useEquipmentHotkey(actor, hotkeyNumber, {
    getEquipmentPage: (selected) => displayedEquipmentPage(runtime, selected),
    useEquippedSlot(selectedActor, slot) {
      if (selectedActor !== actor || actor !== getLocalActor(runtime))
        throw new TypeError('Equipment hotkeys only have this runtime local actor');
      if (typeof selectedRule !== 'function') throw new TypeError('使用装备槽物品 is not a function');
      return Reflect.apply(selectedRule, receiver, [slot, actor]);
    },
  });
}
