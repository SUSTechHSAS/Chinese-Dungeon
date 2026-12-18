/**
 * content/key-bindings
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { useLocalEquipmentHotkey } from '../application/player-equipment-hotkeys.js';

export const id = 'content/key-bindings';

export function install($game) {
  // Original statement 43, HTML line 6602
  $game.addInitializer(43, function () {
    $game.initialize('功能键映射', {
      1: () => useLocalEquipmentHotkey($game, 1),
      2: () => useLocalEquipmentHotkey($game, 2),
      3: () => useLocalEquipmentHotkey($game, 3),
      4: () => useLocalEquipmentHotkey($game, 4),
      5: () => useLocalEquipmentHotkey($game, 5),
      6: () => useLocalEquipmentHotkey($game, 6),
      7: () => useLocalEquipmentHotkey($game, 7),
      q: () => $game.rules.editorSettings.处理HUD切换按钮点击.call(void 0),
      e: () => {
        $game.state.ui.界面可见性.背包 = !$game.state.ui.界面可见性.背包;
        $game.rules.inventory.切换背包显示.call(void 0);
      },
      g: $game.rules.inventory.切换日志显示,
      f: $game.rules.interaction.尝试互动,
      z: $game.rules.saveFiles.导出存档,
      t: $game.rules.teleport.打开传送菜单,
      j: () => {
        $game.rules.equipment.切换装备页.call(void 0, -1);
      },
      k: () => {
        $game.rules.equipment.切换装备页.call(void 0, 1);
      },
      u: () => {
        $game.rules.lifecycle.玩家死亡.call(void 0, '自杀');
      },
      r: $game.rules.customLevels.重置创意关卡,
      c: $game.rules.recipeBook.打开配方书,
    });
  });
}
