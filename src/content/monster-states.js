/**
 * content/monster-states
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/monster-states';

export function install($game) {
  // Original statement 35, HTML line 6509
  $game.addInitializer(35, function () {
    $game.initialize('怪物状态', {
      休眠: 0,
      活跃: 1,
      攻击: 2,
    });
  });
}
