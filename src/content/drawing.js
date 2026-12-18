/**
 * content/drawing
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/drawing';

export function install($game) {
  // Original statement 42, HTML line 6573
  $game.addInitializer(42, function () {
    $game.initialize('绘图常量', {
      颜色: {
        房间: '#3a506b',
        走廊: '#2b2d42',
        门: '#8b4513',
        水: '#3498DB',
        草地: '#28B463',
        冰: '#A9CCE3',
        岩浆: '#FF4500',
        血冰: '#E74C3C',
        血水: '#800000', // 深红色
        墙壁: '#1a1a1a',
        默认: '#1a1a1a',
      },
      命令行字符: {
        水: '~',
        草地: '"',
        冰: '*',
        岩浆: '≈',
        血冰: 'x',
        血水: '≈', // 使用与水相同的字符或相近的
        门: '+',
        上锁的门: '#',
        走廊: '·',
        房间: '.',
        默认: ' ',
      },
    });
  });
}
