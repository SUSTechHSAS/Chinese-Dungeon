/**
 * content/colors
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/colors';

export function install($game) {
  // Original statement 36, HTML line 6514
  $game.addInitializer(36, function () {
    $game.initialize('颜色表', [
      '#00FF00', // 绿色
      '#0000FF', // 蓝色
      '#FFFF00', // 黄色
      '#FF00FF', // 品红
      '#FF0000', // 红色
      '#800080', //紫色
    ]);
  });
}
