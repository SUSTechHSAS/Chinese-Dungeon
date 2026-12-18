import { applyProfessionForRuntime } from '../../application/professions.js';

/**
 * features/player/professions
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/player/professions';

export function install($game) {
  // Original statement 1025, HTML line 66561
  $game.defineFunction('应用职业效果', function 应用职业效果(actor, 职业, 给予物品 = true) {
    return applyProfessionForRuntime($game, actor, 职业, 给予物品);
  });
}
