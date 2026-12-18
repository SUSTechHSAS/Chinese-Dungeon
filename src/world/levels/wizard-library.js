import {
  checkWizardCrystalObjectiveLocally,
  generateWizardFinalPortalLocally,
  generateWizardLibraryForRuntime,
  generateWizardRuneCircleGroupLocally,
} from '../../application/wizard-library.js';

/**
 * world/levels/wizard-library
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/levels/wizard-library';

export function install($game) {
  // Original statement 1006, HTML line 65461
  $game.defineFunction('生成符文圈群组', function 生成符文圈群组(房间, 数量 = 1) {
    return generateWizardRuneCircleGroupLocally($game, 房间, 数量);
  });

  // Original statement 1007, HTML line 65512
  $game.defineFunction('生成法师图书馆', function 生成法师图书馆() {
    return generateWizardLibraryForRuntime($game);
  });

  // Original statement 1008, HTML line 65819
  $game.defineFunction('检查所有水晶状态', function 检查所有水晶状态() {
    return checkWizardCrystalObjectiveLocally($game);
  });

  // Original statement 1009, HTML line 65836
  $game.defineFunction('生成最终传送门', function 生成最终传送门() {
    return generateWizardFinalPortalLocally($game);
  });
}
