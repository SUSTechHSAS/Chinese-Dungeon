import { entityContent } from '../../../application/entity-content-context.js';
import { getLocalItemBombPorts, withItemBombPorts } from '../../../application/item-bomb.js';
import {
  bombBlastRadius,
  calculateBombBlastRange,
  checkBombBlastPath,
  removeBomb,
  showBombBlast,
  triggerBomb,
  updateBombCountdown,
  useBomb,
} from '../../../features/items/bomb-lifecycle.js';
import { resolveBombBlast } from '../../../features/items/bomb-blast.js';
import { formatBombTooltip } from '../../../ui/items/bomb-tooltip.js';
/**
 * entities/items/objects/炸弹
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/objects/炸弹';

export function install($game) {
  //下面这个物品！！！闪亮登场！
  // Original statement 517, HTML line 36455
  $game.addInitializer(517, function () {
    $game.initialize(
      '炸弹',
      class 炸弹 extends entityContent($game).types.物品 {
        constructor(配置) {
          super({
            类型: '炸弹',
            名称: '炸弹',
            图标: entityContent($game).state.render.图标映射.炸弹,
            品质: 3,
            强化: 配置.强化 || false,
            颜色索引: 配置.颜色索引 === undefined ? 2 : 配置.颜色索引,
            堆叠数量: 配置.数量 || 1,
            能否拾起: 配置.能否拾起 === undefined ? true : 配置.能否拾起,
            ...配置,
            数据: {
              效果描述: '无法对炸弹怪物造成伤害',
              倒计时: 配置.倒计时 || 2,
              爆炸时间: 配置.爆炸时间 || 2,
              爆炸范围: 配置.爆炸范围 || 3,
              伤害: 配置.伤害 || 30,
              来源: 配置.来源 || '玩家',
              ...配置.数据,
            },
          });
        }
        获取提示() {
          return formatBombTooltip(this, () => super.获取提示());
        }
        使用(玩家使用 = true, x0 = 0, y0 = 0) {
          const ports = getLocalItemBombPorts($game);
          return useBomb(ports.actor, this, 玩家使用, x0, y0, ports, () => super.使用());
        }
        更新倒计时() {
          return withItemBombPorts($game, this, (ports) => updateBombCountdown(this, ports));
        }

        触发爆炸() {
          return withItemBombPorts($game, this, () => triggerBomb(this));
        }

        计算爆炸范围() {
          return withItemBombPorts($game, this, (ports) => calculateBombBlastRange(this, ports));
        }

        检查路径可行性(fromX, fromY, toX, toY) {
          return withItemBombPorts($game, this, (ports) => checkBombBlastPath(fromX, fromY, toX, toY, ports));
        }

        显示爆炸效果(爆炸范围) {
          return withItemBombPorts($game, this, (ports) => showBombBlast(this, 爆炸范围, ports));
        }
        移除自身() {
          return withItemBombPorts($game, this, (ports) => removeBomb(this, ports));
        }
        get 爆炸范围() {
          return bombBlastRadius(this);
        }
        处理爆炸效果(爆炸范围) {
          return withItemBombPorts($game, this, (ports) => resolveBombBlast(this, 爆炸范围, ports));
        }
      },
    );
  });
}
