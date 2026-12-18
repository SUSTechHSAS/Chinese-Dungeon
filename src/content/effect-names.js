/**
 * content/effect-names
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/effect-names';

export function install($game) {
  // Original statement 38, HTML line 6543
  $game.addInitializer(38, function () {
    $game.initialize('效果名称编号映射', {
      治疗: 0,
      能量: 1,
      神龟: 2,
      狂暴: 3,
      隐身: 4,
      透视: 5,
      中毒: 6,
      缓慢: 7,
      腐蚀: 8,
      眩晕: 9,
      火焰: 10,
      充能: 11,
      恐惧: 12,
      牵制: 13,
      冻结: 14,
      抗火: 15,
      失明: 16,
    });
  });
}
