import { entityContent } from '../../application/entity-content-context.js';
import { triggerPressureSwitch } from '../../application/switch-mechanisms.js';

/** entities/mechanisms/压感开关: registrations grouped by their actual responsibility. */
export const id = 'entities/mechanisms/压感开关';

export function install($game) {
  // Original statement 370, HTML line 23749
  $game.addInitializer(370, function () {
    $game.initialize(
      '压感开关',
      class 压感开关 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '压感开关',
            图标: entityContent($game).state.render.图标映射.压感开关,
            品质: 3,
            颜色索引: 4,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '只有箱子压在上面时才会激活特定开关状态，移开后复原。',
            ...配置,
            数据: {
              关联开关: '红蓝', // 红蓝 或 绿紫
              激活状态: '蓝', // 压上去变成什么颜色
              复原状态: '红', // 移开后变成什么颜色
              压下前状态: null,
              ...配置.数据,
            },
          });
        }

        触发(是激活) {
          return triggerPressureSwitch($game, this, 是激活);
        }
      },
    );
  });
}
