/** entities/traps/隐形毒气陷阱: registrations grouped by their actual responsibility. */
import { entityContent } from '../../application/entity-content-context.js';
import { triggerInvisibleGasTrapForRuntime } from '../../application/invisible-gas-trap.js';
export const id = 'entities/traps/隐形毒气陷阱';

export function install($game) {
  // Original statement 418, HTML line 28834
  $game.addInitializer(418, function () {
    $game.initialize(
      '隐形毒气陷阱',
      class 隐形毒气陷阱 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '陷阱',
            名称: '隐形毒气陷阱',
            图标: entityContent($game).state.render.图标映射.隐形毒气陷阱,
            品质: 2,
            颜色索引: 0,
            能否拾起: true,
            是否正常物品: false,
            阻碍怪物: false,
            是否为隐藏物品: true,
            效果描述: '一个隐藏的毒气陷阱。',
            数据: {
              激活后图标: entityContent($game).state.render.图标映射.毒气,
              关联陷阱ID: 配置.关联陷阱ID || 0,
              中毒强度: 配置.中毒强度 || 2 + (配置.强化 ? 1 : 0),
              中毒持续: 5,
              强化: 配置.强化 || false,
            },
          });
          this.图标 = entityContent($game).state.render.图标映射.隐形毒气陷阱;
        }

        当被收集(进入者, actor) {
          return triggerInvisibleGasTrapForRuntime($game, 进入者, actor, this);
        }

        使用() {
          return false;
        }
      },
    );
  });
}
