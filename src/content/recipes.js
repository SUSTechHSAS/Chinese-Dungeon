/**
 * content/recipes
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/recipes';

export function install($game) {
  // 存储融合结果的物品实例

  // Original statement 694, HTML line 46304
  $game.addInitializer(694, function () {
    $game.initialize('融合配方列表', [
      {
        输入: ['治疗药水', '治疗药水'].sort(),
        输出类: '治疗药水',
        输出数量: 1,
        输出配置: { 强化: true },
      },
      {
        输入: ['钢制长剑', '治疗药水'].sort(),
        输出类: '吸血剑',
        输出数量: 1,
      },
      {
        输入: ['钢制长剑', '钢制长剑'].sort(),
        输出类: '钢制长剑',
        输出数量: 1,
        输出配置: { 强化: true },
      },
    ]);
  });
}
