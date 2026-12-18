import { getCellTypeNameWithRuntime, getExplosionColorWithRuntime } from '../application/dungeon-helpers.js';
import { drawLocalDungeon } from '../application/dungeon-render.js';

/**
 * rendering/dungeon
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'rendering/dungeon';

export function install($game) {
  // Original statement 838, HTML line 53664
  $game.defineFunction('获取爆炸颜色', function 获取爆炸颜色(距离) {
    return getExplosionColorWithRuntime($game, 距离);
  });

  // Original statement 839, HTML line 53672
  $game.defineFunction('获取单元格类名', function 获取单元格类名(type) {
    return getCellTypeNameWithRuntime($game, type);
  });

  // Original statement 840, HTML line 53687
  $game.defineFunction('绘制', function 绘制() {
    return drawLocalDungeon($game);
  });
}
