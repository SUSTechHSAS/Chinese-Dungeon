/**
 * features/player/respawn
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { respawnLocalPlayer } from '../../application/player-respawn.js';
import { runLocalDeathParticles } from '../../application/death-particles.js';

export const id = 'features/player/respawn';

export function install($game) {
  // Original statement 619, HTML line 41516
  $game.defineFunction('生成死亡粒子', function 生成死亡粒子(容器) {
    return runLocalDeathParticles($game, 容器);
  });

  // Original statement 620, HTML line 41567
  $game.defineFunction('处理重生', function 处理重生(保留物品) {
    return respawnLocalPlayer($game, 保留物品);
  });
}
