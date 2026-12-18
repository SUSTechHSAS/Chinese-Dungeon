/**
 * world/environment
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { triggerPotionWaterEffectForRuntime } from '../application/potion-water.js';
import {
  generateEnvironmentClusterWithRuntime,
  generateGlobalEnvironmentWithRuntime,
  generateWaterMonstersWithRuntime,
} from '../application/environment-generation.js';
import { igniteSmokeNetworkForRuntime } from '../application/smoke-ignition.js';
export const id = 'world/environment';

export function install($game) {
  // Original statement 820, HTML line 52861
  $game.defineFunction('生成水怪', function 生成水怪() {
    return generateWaterMonstersWithRuntime($game);
  });

  // Original statement 821, HTML line 52920
  $game.defineFunction('全局生成环境', function 全局生成环境() {
    return generateGlobalEnvironmentWithRuntime($game);
  });

  // Original statement 822, HTML line 53002
  $game.defineFunction('生成环境簇', function 生成环境簇(centerX, centerY, envType) {
    return generateEnvironmentClusterWithRuntime($game, centerX, centerY, envType);
  });

  // Original statement 823, HTML line 53032
  $game.defineFunction('引燃烟雾网络', function 引燃烟雾网络(起始烟雾) {
    return igniteSmokeNetworkForRuntime($game, 起始烟雾);
  });

  // Original statement 824, HTML line 53086
  $game.defineFunction('触发药水水域效果', function 触发药水水域效果(实体, 单元格, actor) {
    return triggerPotionWaterEffectForRuntime($game, 实体, 单元格, actor);
  });
}
