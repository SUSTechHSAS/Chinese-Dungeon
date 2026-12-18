/**
 * entities/npcs/自定义NPC
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
export const id = 'entities/npcs/自定义NPC';

import {
  isActorInteractionTarget as isMarkedActorInteractionTarget,
  markActorInteractionTarget,
} from './actor-interaction-target.js';
import { interactCustomNpcForRuntime } from '../../application/dialogue.js';

/** The ordinary interaction adapter only forwards actor capabilities to real custom NPC entities. */
export function isActorInteractionTarget(item) {
  return isMarkedActorInteractionTarget(item);
}

export function install($game) {
  // Original statement 460, HTML line 31771
  $game.addInitializer(460, function () {
    $game.initialize(
      '自定义NPC',
      class 自定义NPC extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: 'NPC',
            名称: '神秘人',
            图标: entityContent($game).state.render.图标映射.自定义NPC,
            品质: 5,
            颜色索引: 3,
            能否拾起: false,
            是否正常物品: false,
            效果描述: '自定义交互NPC。',
            ...配置,
            数据: {
              对话配置: 配置.数据?.对话配置 || [
                { id: 'start', text: '你好！', options: [{ text: '再见', nextId: 'end' }] },
              ],
              强制对话: 配置.数据?.强制对话 || false,
              ...配置.数据,
            },
          });
          markActorInteractionTarget(this);
        }
        尝试互动(actor = null) {
          const 配置 = this.自定义数据.get('对话配置');
          return interactCustomNpcForRuntime($game, 配置, this, actor);
        }
        使用(actor = null) {
          return this.尝试互动(actor);
        }
      },
    );
  });
}
