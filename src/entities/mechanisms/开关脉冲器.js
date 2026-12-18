import { entityContent } from '../../application/entity-content-context.js';
import {
  advanceLocalSwitchPulserCountdown,
  triggerLocalSwitchPulser,
} from '../../application/switch-pulser.js';
/** entities/mechanisms/开关脉冲器: registrations grouped by their actual responsibility. */
export const id = 'entities/mechanisms/开关脉冲器';

export function install($game) {
  // Original statement 369, HTML line 23580
  $game.addInitializer(369, function () {
    $game.initialize(
      '开关脉冲器',
      class 开关脉冲器 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '开关脉冲器',
            图标: entityContent($game).state.render.图标映射.开关脉冲器,
            品质: 3,
            能否拾起: false,
            阻碍怪物: false,
            是否正常物品: false,
            材质: entityContent($game).data.材质.普通,
            效果描述: '监测特定开关状态并周期性地触发脉冲。',
            ...配置,
            数据: {
              监测状态:
                配置.监测状态 ||
                entityContent($game).state.world.上次放置的开关脉冲器?.自定义数据?.get('监测状态') ||
                '红',
              脉冲范围:
                配置.脉冲范围 ||
                entityContent($game).state.world.上次放置的开关脉冲器?.自定义数据?.get('脉冲范围') ||
                3,
              脉冲冷却:
                配置.脉冲冷却 ||
                entityContent($game).state.world.上次放置的开关脉冲器?.自定义数据?.get('脉冲冷却') ||
                2,
              禁用特效:
                配置.禁用特效 ||
                entityContent($game).state.world.上次放置的开关脉冲器?.自定义数据?.get('禁用特效') ||
                false,
              脉冲冷却剩余: 0,
              ...配置.数据,
            },
          });
          this.正在触发 = false;
        }

        更新倒计时() {
          return advanceLocalSwitchPulserCountdown($game, this);
        }

        触发脉冲() {
          return triggerLocalSwitchPulser($game, this, 开关脉冲器);
        }
      },
    );
  });
}
