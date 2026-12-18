/**
 * content/materials
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/materials';

export function install($game) {
  // Original statement 27, HTML line 5971
  $game.addInitializer(27, function () {
    $game.initialize('材质角标映射', {
      普通: '普',
      木质: '木',
      铁质: '铁',
      玻璃: '璃',
      铜质: '铜',
      金质: '金',
    });
  });
}
