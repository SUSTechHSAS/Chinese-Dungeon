import { entityContent } from '../../application/entity-content-context.js';
import {
  findWormholePositionForRuntime,
  triggerWormholeTrapForRuntime,
} from '../../application/wormhole-trap.js';
import { getWormholeTooltip } from '../../ui/items/wormhole-tooltip.js';

/**
 * entities/traps/隐形虫洞陷阱
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/traps/隐形虫洞陷阱';

export function install($game) {
  // Original statement 422, HTML line 29000
  $game.addInitializer(422, function () {
    $game.initialize(
      '隐形虫洞陷阱',
      class 隐形虫洞陷阱 extends entityContent($game).types.陷阱基类 {
        constructor(配置 = {}) {
          super({
            名称: '虫洞陷阱',
            激活后图标: entityContent($game).state.render.图标映射.虫洞,
            原图标: entityContent($game).state.render.图标映射.虫洞,
            品质: 4,
            效果描述: '不稳定的空间裂隙，会将你传送到一个固定的未知时空。',
            ...配置,
          });
        }

        触发效果(触发者, actor) {
          return triggerWormholeTrapForRuntime($game, this, actor);
        }

        寻找随机合法坐标(目标层数, actor) {
          return findWormholePositionForRuntime($game, actor);
        }

        获取提示() {
          return getWormholeTooltip(this, super.获取提示());
        }
      },
    );
  });
}
