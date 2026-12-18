/**
 * ui/input/equipment-wheel
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  bindEquipmentMiddleClickForRuntime,
  bindEquipmentWheelForRuntime,
} from '../../application/equipment-wheel.js';

export const id = 'ui/input/equipment-wheel';

export function install($game) {
  // Original statement 1035, HTML line 67117
  $game.addInitializer(1035, function () {
    bindEquipmentMiddleClickForRuntime($game);
  });

  // Original statement 1036, HTML line 67126
  $game.addInitializer(1036, function () {
    bindEquipmentWheelForRuntime($game);
  });
}
