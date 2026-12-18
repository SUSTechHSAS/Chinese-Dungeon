import {
  generateAndPlaceRandomRecipeScrollsWithRuntime,
  generateRandomFusionRecipeWithRuntime,
} from '../../application/generated-recipe-scrolls.js';

/**
 * features/crafting/generated-recipes
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/crafting/generated-recipes';

export function install($game) {
  // Original statement 703, HTML line 47363
  $game.addInitializer(703, function () {
    $game.initialize('已发现的程序生成配方', []);
  });

  // Original statement 704, HTML line 47364
  $game.addInitializer(704, function () {
    $game.initialize('程序生成配方列表', []);
  });

  // Original statement 705, HTML line 47365
  $game.defineFunction('生成单个随机融合配方', function 生成单个随机融合配方(层数) {
    return generateRandomFusionRecipeWithRuntime($game, 层数);
  });

  // Original statement 706, HTML line 47525
  $game.defineFunction('生成并放置随机配方卷轴', function 生成并放置随机配方卷轴(层数) {
    return generateAndPlaceRandomRecipeScrollsWithRuntime($game, 层数);
  });
}
