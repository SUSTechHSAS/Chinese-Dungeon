/** ui/hud/components: registrations grouped by their actual responsibility. */
import {
  createHudContainerTypeWithRuntime,
  createHudProgressTypeWithRuntime,
  createHudTextTypeWithRuntime,
} from '../../application/hud-components.js';

export const id = 'ui/hud/components';

export function install($game) {
  // Original statement 531, HTML line 37599
  $game.addInitializer(531, function () {
    $game.initialize('界面元素基类', createHudContainerTypeWithRuntime($game));
  });

  // Original statement 532, HTML line 37621
  $game.addInitializer(532, function () {
    $game.initialize('文本元素', createHudTextTypeWithRuntime($game));
  });

  // Original statement 533, HTML line 37658
  $game.addInitializer(533, function () {
    $game.initialize('进度条元素', createHudProgressTypeWithRuntime($game));
  });
}
