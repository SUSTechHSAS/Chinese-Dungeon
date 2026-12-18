/**
 * content/save-security
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/save-security';

export function install($game) {
  // Original statement 810, HTML line 52593
  $game.addInitializer(810, function () {
    $game.initialize('安全参数', {
      方程组: [
        {
          a: 7,
          b: 3,
          c: 2,
          d: 5,
        },
        {
          a: 4,
          b: 9,
          c: 6,
          d: 8,
        },
      ],
      模数: 9973,
    });
  });
}
