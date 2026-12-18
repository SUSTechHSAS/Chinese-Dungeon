/**
 * content/monster-pool
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/monster-pool';

export function install($game) {
  // Original statement 46, HTML line 6782
  $game.addInitializer(46, function () {
    $game.initialize('创建怪物池', () => ({
      普通房间: [
        { 类: $game.types.怪物, 权重: 45, 最小层: 0 },
        { 类: $game.types.盔甲怪物, 权重: 30, 最小层: 0 },
        { 类: $game.types.敏捷怪物, 权重: 15, 最小层: 2 },
        { 类: $game.types.远攻怪物, 权重: 25, 最小层: 1 },
        { 类: $game.types.炸弹怪物, 权重: 15, 最小层: 3 },
        { 类: $game.types.冰冻怪物, 权重: 15, 最小层: 2 },
        { 类: $game.types.仙人掌怪物, 权重: 25, 最小层: 1 },
        { 类: $game.types.大史莱姆怪物, 权重: 15, 最小层: 2 },
        { 类: $game.types.瞬移怪物, 权重: 10, 最小层: 3 },
        { 类: $game.types.伪装怪物, 权重: 8, 最小层: 1 },
        { 类: $game.types.腐蚀怪物, 权重: 12, 最小层: 2 },
        { 类: $game.types.盗贼怪物, 权重: 10, 最小层: 4 },
        { 类: $game.types.萨满怪物, 权重: 7, 最小层: 3 },
        { 类: $game.types.召唤师怪物, 权重: 7, 最小层: 4 },
        { 类: $game.types.吸能怪物, 权重: 11, 最小层: 1 },
        { 类: $game.types.剧毒云雾怪物, 权重: 9, 最小层: 2 },
        { 类: $game.types.旋风怪物, 权重: 10, 最小层: 4 },
        { 类: $game.types.恐惧怪物, 权重: 10, 最小层: 3 },
        { 类: $game.types.超速怪物, 权重: 12, 最小层: 4 },
        { 类: $game.types.复活怪物, 权重: 14, 最小层: 5 },
        { 类: $game.types.吸血鬼, 权重: 8, 最小层: 0 },
        { 类: $game.types.分裂怪物, 权重: 10, 最小层: 6 },
        { 类: $game.types.巨人怪物, 权重: 12, 最小层: 7 },
        { 类: $game.types.巡逻怪物, 权重: 5, 最小层: 7 },
        { 类: $game.types.反弹怪物, 权重: 20, 最小层: 2 },
        { 类: $game.types.蜘蛛怪物, 权重: 25, 最小层: 1 },
        { 类: $game.types.魔法师, 权重: 8, 最小层: 6 },
        { 类: $game.types.蜈蚣怪物, 权重: 12, 最小层: 5 },
      ],
      上锁房间: [
        { 类: $game.types.炸弹怪物, 权重: 35, 最小层: 1 },
        { 类: $game.types.远攻怪物, 权重: 30, 最小层: 3 },
        { 类: $game.types.敏捷怪物, 权重: 35, 最小层: 2 },
        { 类: $game.types.冰冻怪物, 权重: 15, 最小层: 0 },
        { 类: $game.types.盔甲怪物, 权重: 30, 最小层: 0 },
        { 类: $game.types.仙人掌怪物, 权重: 30, 最小层: 1 },
        { 类: $game.types.大史莱姆怪物, 权重: 20, 最小层: 2 },
        { 类: $game.types.瞬移怪物, 权重: 15, 最小层: 3 },
        { 类: $game.types.伪装怪物, 权重: 12, 最小层: 1 },
        { 类: $game.types.腐蚀怪物, 权重: 18, 最小层: 2 },
        { 类: $game.types.盗贼怪物, 权重: 18, 最小层: 1 },
        { 类: $game.types.萨满怪物, 权重: 5, 最小层: 3 },
        { 类: $game.types.召唤师怪物, 权重: 4, 最小层: 4 },
        { 类: $game.types.吸能怪物, 权重: 9, 最小层: 1 },
        { 类: $game.types.剧毒云雾怪物, 权重: 7, 最小层: 2 },
        { 类: $game.types.旋风怪物, 权重: 12, 最小层: 3 },
        { 类: $game.types.恐惧怪物, 权重: 15, 最小层: 3 },
        { 类: $game.types.超速怪物, 权重: 15, 最小层: 4 },
        { 类: $game.types.复活怪物, 权重: 10, 最小层: 2 },
        { 类: $game.types.吸血鬼, 权重: 8, 最小层: 0 },
        { 类: $game.types.分裂怪物, 权重: 15, 最小层: 6 },
        { 类: $game.types.巨人怪物, 权重: 15, 最小层: 7 },
        { 类: $game.types.巡逻怪物, 权重: 5, 最小层: 7 },
        { 类: $game.types.反弹怪物, 权重: 25, 最小层: 2 },
        { 类: $game.types.蜘蛛怪物, 权重: 25, 最小层: 1 },
        { 类: $game.types.蜈蚣怪物, 权重: 15, 最小层: 5 },
      ],
    }));
  });
}
