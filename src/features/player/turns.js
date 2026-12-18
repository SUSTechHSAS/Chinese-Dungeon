import { runLocalWorldTurn } from '../../application/world-turn.js';
import { landLocalPlayer } from '../../application/player-landing.js';
import { landLocalPet } from '../../application/pet-movement.js';
import { revealLocalPlayerCave } from '../../application/player-vision.js';
import { processLocalOneWayRoomEntry } from '../../application/one-way-room-entry.js';
import { showPlayerUpgrade } from '../../application/player-upgrade.js';
import { getDirectionChinese } from './direction.js';
/**
 * features/player/turns
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/player/turns';

export function install($game) {
  // Original statement 675, HTML line 44936
  $game.defineFunction('获取方向中文', function 获取方向中文(dx, dy) {
    return getDirectionChinese(dx, dy);
  });

  // Original statement 676, HTML line 44945
  $game.defineFunction('显示升级界面', function 显示升级界面(actor = null) {
    return showPlayerUpgrade($game, actor);
  });

  // Original statement 677, HTML line 45003
  $game.defineFunction('处理宠物着陆效果', function 处理宠物着陆效果(宠物, 旧X, 旧Y, 新X, 新Y) {
    return landLocalPet($game, 宠物, 旧X, 旧Y, 新X, 新Y);
  });

  // Original statement 678, HTML line 45025
  $game.defineFunction('处理回合逻辑', function 处理回合逻辑() {
    return runLocalWorldTurn($game);
  });

  // Original statement 679, HTML line 45173
  $game.defineFunction('处理玩家着陆效果', function 处理玩家着陆效果(旧X, 旧Y, 新X, 新Y, actor = null) {
    return landLocalPlayer($game, 旧X, 旧Y, 新X, 新Y, actor);
  });

  // Original statement 680, HTML line 45372
  $game.defineFunction('更新洞穴视野', function 更新洞穴视野() {
    return revealLocalPlayerCave($game);
  });

  // Original statement 681, HTML line 45387
  $game.defineFunction('处理单向房间', function 处理单向房间(旧X, 旧Y, 新X, 新Y) {
    return processLocalOneWayRoomEntry($game, 旧X, 旧Y, 新X, 新Y);
  });
}
