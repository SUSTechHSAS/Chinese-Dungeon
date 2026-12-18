import { getLocalEquipmentPorts } from '../../application/equipment.js';
import { bindEquipmentInput } from '../../ui/inventory/equipment-input.js';
import { renderEquipmentSlots, switchEquipmentPage } from '../../ui/inventory/equipment-view.js';
/**
 * ui/inventory/equipment
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'ui/inventory/equipment';

export function install($game) {
  // Original statement 757, HTML line 50185
  $game.defineFunction('初始化装备系统', function 初始化装备系统() {
    return bindEquipmentInput(getLocalEquipmentPorts($game));
  });

  // Original statement 758, HTML line 50289
  $game.defineFunction('切换装备页', function 切换装备页(方向) {
    return switchEquipmentPage(getLocalEquipmentPorts($game), 方向);
  });

  // Original statement 759, HTML line 50318
  $game.defineFunction('更新装备显示', function 更新装备显示() {
    return renderEquipmentSlots(getLocalEquipmentPorts($game));
  });
}
