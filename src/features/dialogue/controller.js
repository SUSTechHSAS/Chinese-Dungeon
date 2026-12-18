import { openDialogueSessionForRuntime } from '../../application/dialogue-session.js';
/**
 * features/dialogue/controller
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/dialogue/controller';

export function install($game) {
  // Original statement 969, HTML line 59071
  $game.defineFunction('显示对话界面', function 显示对话界面(对话配置, npc实例, actor = null) {
    return openDialogueSessionForRuntime($game, 对话配置, npc实例, actor);
  });
}
