/**
 * content/catalog
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { getAvailableDefinitionsWithRuntime } from '../application/content-catalog.js';

export const id = 'content/catalog';

export function install($game) {
  // Original statement 271, HTML line 9072

  // Original statement 272, HTML line 9338
  $game.defineFunction('获取所有可用的定义', function 获取所有可用的定义() {
    return getAvailableDefinitionsWithRuntime($game);
  });

  // Original statement 547; source retained in content-manifest.json
  $game.addInitializer(547, function () {
    $game.state.world.物品池 = $game.data.创建物品池.call(void 0);
  });

  // Original statement 548; source retained in content-manifest.json
  $game.addInitializer(548, function () {
    $game.state.world.怪物池 = $game.data.创建怪物池.call(void 0);
  });
}
