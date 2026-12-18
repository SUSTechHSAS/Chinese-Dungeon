/**
 * content/effect-colors
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/effect-colors';

export function install($game) {
  // Original statement 37, HTML line 6523
  $game.addInitializer(37, function () {
    $game.initialize('效果颜色编号映射', [
      '#ff0000', // 0: 治疗
      '#00ff00', // 1: 能量
      '#2196F3', // 2: 神龟
      '#FF9800', // 3: 狂暴
      '#808080', // 4: 隐身
      '#9C27B0', // 5: 透视
      '#008000', // 6: 中毒
      '#888888', // 7: 缓慢
      '#8FBC8F', // 8: 腐蚀
      '#FFEB3B', // 9: 眩晕
      '#CC5500', // 10: 火焰
      '#FFD700', // 11: 充能
      '#8A2BE2', // 12: 恐惧
      '#A0522D', // 13: 牵制
      '#2196F3', // 14: 冻结
      '#CD5C5C', // 15: 抗火 (印度红)
      '#333333', // 16: 失明 (深灰)
    ]);
  });
}
