/**
 * world/generation/spawning
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/generation/spawning';
import {
  chooseWeighted,
  generateItems,
  generateMonsterPlan,
  generateMonsters,
} from '../../application/world-population.js';

export function install($game) {
  // Original statement 614, HTML line 41182
  $game.defineFunction('生成物品', function 生成物品(生成房间 = null) {
    return generateItems($game, 生成房间);
  });

  // Original statement 615, HTML line 41265
  $game.addInitializer(615, function () {
    $game.initialize('怪物引入计划', new Map());
  });

  // Original statement 616, HTML line 41267
  $game.defineFunction('生成怪物引入计划', function 生成怪物引入计划() {
    return generateMonsterPlan($game);
  });

  // Original statement 617, HTML line 41328
  $game.defineFunction('生成怪物', function 生成怪物() {
    return generateMonsters($game);
  });

  // Original statement 618, HTML line 41485
  $game.defineFunction('加权随机选择', function 加权随机选择(选项列表) {
    return chooseWeighted($game, 选项列表);
  });
}
