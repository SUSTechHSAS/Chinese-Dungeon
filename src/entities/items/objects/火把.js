import { entityContent } from '../../../application/entity-content-context.js';
import {
  registerLocalPlayerItemActorCallback,
  registerLocalPlayerItemUse,
} from '../../../application/player-item-use.js';
import {
  collectTorchForRuntime,
  dropTorchForRuntime,
  equipTorchForRuntime,
  extinguishTorchForRuntime,
  unequipTorchForRuntime,
  updateTorchForRuntime,
  useTorchForRuntime,
} from '../../../application/fire-lifecycle.js';
/**
 * entities/items/objects/火把
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/火把';

export function install($game) {
  // Original statement 451, HTML line 30794
  $game.addInitializer(451, function () {
    $game.initialize(
      '火把',
      class 火把 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '工具',
            名称: '火把',
            图标: entityContent($game).state.render.图标映射.火焰,
            品质: 1,
            颜色索引: 2,
            堆叠数量: 配置.数量 || 1,
            最大堆叠数量: 1,
            效果描述: `装备后视野+${2 + (配置.强化 ? 1 : 0)}，丢地上光照${
              3 + (配置.强化 ? 1 : 0)
            }格。每回合消耗耐久。`,
            强化: 配置.强化 || false,
            数据: {
              耐久: 配置.耐久 || 400 + (配置.强化 ? 400 : 0),
              原耐久: 400 + (配置.强化 ? 400 : 0),
              光照范围: 3 + (配置.强化 ? 1 : 0),
              视野加成: 2 + (配置.强化 ? 1 : 0),
              倒计时: 配置.耐久 || 400 + (配置.强化 ? 400 : 0),
              爆炸时间: 配置.耐久 || 400 + (配置.强化 ? 400 : 0),
              不可破坏: false,
              ...配置.数据,
            },
          });
          this.是否被丢弃 = 配置.是否被丢弃 ?? false;
          registerLocalPlayerItemUse($game, this, 火把.prototype.使用, 'actor-first');
          registerLocalPlayerItemActorCallback($game, this, '装备', 火把.prototype.装备);
          registerLocalPlayerItemActorCallback($game, this, '取消装备', 火把.prototype.取消装备);
          registerLocalPlayerItemActorCallback($game, this, '当被丢弃', 火把.prototype.当被丢弃);
        }

        装备(actor = null) {
          return equipTorchForRuntime($game, this, actor);
        }

        取消装备(actor = null) {
          return unequipTorchForRuntime($game, this, actor);
        }

        更新倒计时(actor = null) {
          return updateTorchForRuntime($game, this, actor);
        }

        触发爆炸(actor = null) {
          return extinguishTorchForRuntime($game, this, actor);
        }

        使用(actor = null) {
          return useTorchForRuntime($game, this, actor);
        }

        当被丢弃(x, y, actor = null) {
          return dropTorchForRuntime($game, this, x, y, actor);
        }

        当被收集(进入者, actor = null) {
          return collectTorchForRuntime($game, this, 进入者, actor);
        }
      },
    );
  });
}
