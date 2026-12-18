/**
 * content/tutorial-levels
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/tutorial-levels';

export function install($game) {
  // Original statement 33, HTML line 6465
  $game.addInitializer(33, function () {
    $game.initialize('教程关卡列表', [
      {
        标题: '基础：移动与互动',
        描述: '学习如何在中文地牢中移动、与环境互动。',
        文件名: 'tutorial_basics.json',
      },
      {
        标题: '进阶：战斗与策略',
        描述: '掌握装备武器、攻击怪物以及使用物品的基本技巧。',
        文件名: 'tutorial_combat.json',
      },
      {
        标题: '挑战：机关与解谜',
        描述: '了解如何应对地牢中的各种机关和谜题。',
        文件名: 'tutorial_puzzles.json',
      },
      {
        标题: '挑战：机关与解谜',
        描述: '了解如何应对地牢中的各种机关和谜题。',
        文件名: 'tutorial_puzzles.json',
      },
      {
        标题: '挑战：机关与解谜',
        描述: '了解如何应对地牢中的各种机关和谜题。',
        文件名: 'tutorial_puzzles.json',
      },
      {
        标题: '挑战：机关与解谜',
        描述: '了解如何应对地牢中的各种机关和谜题。',
        文件名: 'tutorial_puzzles.json',
      },
    ]);
  });
}
