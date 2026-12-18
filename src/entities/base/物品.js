import { entityContent } from '../../application/entity-content-context.js';
import { updateItemCountdown, removePlacedItem } from '../../application/item-lifecycle.js';
import {
  equipItemForRuntime,
  unequipItemForRuntime,
  clearItemForRuntime,
} from '../../application/item-equipment.js';
import { createItemDisplayElementForRuntime } from '../../application/item-display-element.js';
import { createItemIdentityWithRuntime } from '../../application/item-cloning.js';
import { getItemTooltipForRuntime } from '../../application/item-tooltip.js';
import { canStackItemForRuntime, compareItemDataForRuntime } from '../../application/item-stacking.js';
import { refreshBaseItemDisplayElement } from '../../ui/items/item-display-element.js';
import { getItemColorTableForRuntime } from '../../application/item-presentation-context.js';

/**
 * entities/base/物品
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/base/物品';

export function install($game) {
  // Original statement 325, HTML line 19175
  $game.addInitializer(325, function () {
    $game.initialize(
      '物品',
      class 物品 {
        constructor(配置 = {}) {
          this.类型 = 配置.类型 || '其他物品';
          this.名称 = 配置.名称 || '未命名物品';
          this.图标 = 配置.图标 || '◎'; //图标要使用图标映射
          this.品质 = 配置.品质 || 1;
          this.堆叠数量 = 配置.堆叠数量 || 1;
          const 材料列表 = Object.values(entityContent($game).data.材质);
          this.材质 =
            配置.材质 ??
            材料列表[Math.floor(entityContent($game).state.game.prng.call(void 0) * 材料列表.length)];
          this.最大堆叠数量 = 配置.最大堆叠数量 || entityContent($game).data.最大堆叠数;
          this.颜色索引 = 配置.颜色索引 ?? (配置.品质 - 1 || 0);
          if (配置.数据 instanceof Map) {
            this.自定义数据 = new Map([...配置.数据]);
          } else {
            this.自定义数据 = new Map(Object.entries(配置.数据 || {}));
          }

          const date = new Date();
          this.唯一标识 = 配置.唯一标识 || createItemIdentityWithRuntime($game);
          this.已装备 = 配置.已装备 || false;
          this.装备槽位 = 配置.已装备 || null;
          this.x = 配置.x === 0 ? 0 : 配置.x || null;
          this.y = 配置.y === 0 ? 0 : 配置.y || null;
          this.显示元素 = null;
          this.isActive = false; //屎山莫动
          this.强化 = 配置.强化 || false;
          this.能否拾起 = 配置.能否拾起 === undefined ? true : 配置.能否拾起;
          this.是否正常物品 = 配置.是否正常物品 === undefined ? true : 配置.是否正常物品; // 用于配置是否是只能存在于地图上被玩家使用的物品
          this.效果描述 = 配置.效果描述 || null;
          this.是否隐藏 = 配置.是否隐藏 || false; //是否在背包中显示
          this.是否为隐藏物品 = 配置.是否为隐藏物品 || false; //是否在地图上显示
          this.阻碍怪物 = 配置.阻碍怪物 !== undefined ? 配置.阻碍怪物 : true;
          this.是否被丢弃 = 配置.是否被丢弃 ?? false;
        }
        装备() {
          return equipItemForRuntime($game, this);
        }

        取消装备() {
          return unequipItemForRuntime($game, this);
        }
        获取名称() {
          return `${this.显示名称} [${this.品质} 级]` + (this.强化 ? ` [强化]` : ``);
        }

        使用() {
          this.堆叠数量 -= 1;
          return true;
        }
        当被收集(进入者) {
          return true;
        }
        更新倒计时() {
          return updateItemCountdown($game, this);
        }
        当被丢弃(x, y) {
          return true;
        }
        可交互目标(目标) {
          return false;
        }
        刷新显示() {
          return refreshBaseItemDisplayElement(this);
        }

        获取提示() {
          return getItemTooltipForRuntime($game, this);
        }
        安全销毁() {
          return clearItemForRuntime($game, this);
        }
        移除自身() {
          return removePlacedItem($game, this);
        }
        get 显示图标() {
          return this.图标;
        }
        get 显示名称() {
          return this.名称;
        }
        get 颜色表() {
          return getItemColorTableForRuntime($game);
        }
        生成显示元素(用途 = '背包') {
          return createItemDisplayElementForRuntime($game, this, 用途);
        }
        可堆叠于(其他物品) {
          return canStackItemForRuntime($game, this, 其他物品);
        }
        比较自定义数据(其他数据) {
          return compareItemDataForRuntime($game, this, 其他数据);
        }
      },
    );
  });
}
