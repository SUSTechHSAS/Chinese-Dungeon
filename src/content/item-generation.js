/**
 * content/item-generation
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/item-generation';

export function install($game) {
  // Original statement 44, HTML line 6629
  $game.addInitializer(44, function () {
    $game.initialize('物品生成配置', {
      基础概率: {
        普通房间: 0.4,
        上锁房间: 0.7,
      },
      品质权重: {
        1: [60, 0], // 品质: [基础刷新概率,随层数增长的附加刷新概率]
        2: [25, 20],
        3: [10, 30],
        4: [5, 40],
        5: [0, 10],
      },
      类型分布: {
        普通房间: [
          { 类型: '武器', 权重: 40 },
          { 类型: '防具', 权重: 30 },
          { 类型: '药水', 权重: 20 },
          { 类型: '卷轴', 权重: 10 },
          { 类型: '工具', 权重: 25 },
          { 类型: '宠物', 权重: 10 },
          { 类型: '饰品', 权重: 8 },
        ],
        上锁房间: [
          { 类型: '卷轴', 权重: 30 },
          { 类型: '武器', 权重: 30 },
          { 类型: '药水', 权重: 25 },
          { 类型: '防具', 权重: 15 },
          { 类型: '工具', 权重: 25 },
          { 类型: '宠物', 权重: 10 },
          { 类型: '饰品', 权重: 10 },
        ],
      },
    });
  });
}
