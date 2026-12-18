/**
 * content/audio
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/audio';

export function install($game) {
  // Original statement 173, HTML line 7708
  $game.addInitializer(173, function () {
    $game.initialize('音效文件', {
      UI点击: 'sounds/ui_click.wav',
      玩家移动: 'sounds/player_move.wav',
      玩家受伤: 'sounds/player_hit.wav',
      玩家死亡: 'sounds/player_death.mp3',
      攻击挥空: 'sounds/swing.wav',
      攻击命中: 'sounds/attack_hit.wav',
      怪物受伤: 'sounds/monster_hit.wav',
      收集物品: 'sounds/collect.wav',
      使用物品: 'sounds/use_item.wav',
      装备物品: 'sounds/equip.wav',
      打开背包: 'sounds/open_bag.wav',
      关闭背包: 'sounds/close_bag.wav',
      下楼: 'sounds/stairs.wav',
      成功: 'sounds/success.wav',
      失败: 'sounds/error.wav',
      解锁: 'sounds/unlock.wav',
      传送: 'sounds/teleport.wav',
    });
  });
}
