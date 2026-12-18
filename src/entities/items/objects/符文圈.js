/**
 * entities/items/objects/符文圈
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
import {
  applyRuneCircleEffectForRuntime,
  getRuneCircleColorTableForRuntime,
  registerRuneCircleTimerForRuntime,
  updateRuneCircleForRuntime,
} from '../../../application/rune-circle.js';
export const id = 'entities/items/objects/符文圈';

export function install($game) {
  // Original statement 495, HTML line 34804
  $game.addInitializer(495, function () {
    $game.initialize(
      '符文圈',
      class 符文圈 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: `${配置.效果类型}符文圈`,
            图标: entityContent($game).state.render.图标映射.符文圈,
            品质: 5,
            颜色索引: entityContent($game).data.效果名称编号映射[配置.效果类型] || 0,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,

            效果描述: '周期性激活的魔法符文。',
            数据: {
              周期: 配置.周期 || 10,
              剩余周期:
                配置.剩余周期 ??
                Math.floor(entityContent($game).state.game.prng.call(void 0) * (配置.周期 || 10)),
              持续时间: 配置.持续时间 || 3,
              效果类型: 配置.效果类型 || '狂暴',
              强度: 配置.强度 || 2,
              ...配置.数据,
            },
            ...配置,
          });
          registerRuneCircleTimerForRuntime($game, this);
        }

        更新倒计时(actor) {
          return updateRuneCircleForRuntime($game, this, actor, (selectedActor) =>
            Reflect.apply(this.应用效果, this, [selectedActor]),
          );
        }

        应用效果(actor) {
          return applyRuneCircleEffectForRuntime($game, this, actor);
        }

        get 颜色表() {
          return getRuneCircleColorTableForRuntime($game);
        }
      },
    );
  });
}
