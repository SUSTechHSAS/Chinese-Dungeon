/**
 * entities/monsters/仙人掌怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterSpecialEffectsPorts } from '../../application/monster-special-effects.js';
import { damageCactusMonster } from '../../features/monsters/special-effects.js';
export const id = 'entities/monsters/仙人掌怪物';

export function install($game) {
  // Original statement 321, HTML line 18148
  $game.addInitializer(321, function () {
    $game.initialize(
      '仙人掌怪物',
      class 仙人掌怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          const 随机品质 =
            1 +
            Math.floor(
              entityContent($game).state.game.prng.call(void 0) *
                entityContent($game).state.game.prng.call(void 0) *
                4,
            );
          const 荆棘卷轴实例 = new (entityContent($game).types.附魔卷轴)({
            品质: 随机品质, // 使用随机品质
            已解锁: true, // 默认掉落已鉴定
            强化: 配置.强化 || false, // 可选：继承强化状态
          });

          // 手动设置附魔效果为荆棘
          const 效果名 = '荆棘附魔';
          const 效果索引 = 荆棘卷轴实例.效果名.indexOf(效果名);

          if (效果索引 !== -1) {
            荆棘卷轴实例.附魔效果 = 荆棘卷轴实例.附魔池[效果索引]; // 设置效果函数
            荆棘卷轴实例.当前附魔效果名 = 效果名;
            荆棘卷轴实例.效果描述 = `为防御装备附加${效果名} ${'I'.repeat(随机品质)}级`; // 更新描述
            荆棘卷轴实例.名称 = `${效果名}卷轴`; // 可以考虑更新名称
            荆棘卷轴实例.颜色索引 = 随机品质 - 1; // 根据品质更新颜色
          }
          super({
            图标: entityContent($game).state.render.图标映射.仙人掌怪物,
            类型: '仙人掌怪物',
            掉落物: 荆棘卷轴实例,
            掉落概率: 0.3 + (配置.强化 ? 0.15 : 0),
            房间ID: 配置.房间ID || null,
            x: 配置.x || null,
            y: 配置.y || null,
            状态: 配置.状态 || entityContent($game).data.怪物状态.休眠,
            强化: 配置.强化 || false,
            生命值: 配置.基础生命值 || 30,
            基础攻击力: 配置.基础攻击力 || 3,
            移动率: 配置.移动率 || 0.7,
            ...配置,
          });
        }
        受伤(伤害, 来源 = null) {
          const ports = getLocalMonsterSpecialEffectsPorts($game);
          return damageCactusMonster(ports.actor, this, 伤害, 来源, ports, (amount, source) =>
            super.受伤(amount, source),
          );
        }
      },
    );
  });
}
