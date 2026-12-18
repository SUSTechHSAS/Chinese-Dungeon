import { entityContent } from '../../application/entity-content-context.js';
import {
  registerCellViewType,
  drawLocalCell,
  drawLocalCellItem,
  localCellItemColor,
} from '../../application/cell-render.js';
/**
 * entities/base/单元格
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/base/单元格';

export function install($game) {
  // 单元格类
  // Original statement 545, HTML line 37806
  $game.addInitializer(545, function () {
    $game.initialize(
      '单元格',
      class 单元格 {
        constructor(x, y) {
          this.x = x;
          this.y = y;
          this.类型 = null;
          this.墙壁 = { 上: false, 右: false, 下: false, 左: false };
          this.钥匙ID = null;
          this.颜色索引 = entityContent($game).data.颜色表.length;
          this.关联物品 = null;
          this.关联怪物 = null;
          this.背景类型 = entityContent($game).data.单元格类型.墙壁;
          this.isOneWay = false;
          this.oneWayAllowedDirection = null;
          this.doorOrientation = null;
          this.是否强制墙壁 = false;
          this.阻碍视野 = false;
          this.环境 = null;
          this.已探索暗河 = false;
          this.药水数据 = null;
          this.已揭示 = false;
        }

        绘制() {
          return drawLocalCell($game, this);
        }
        绘制物品(屏幕X, 屏幕Y) {
          return drawLocalCellItem($game, this, 屏幕X, 屏幕Y);
        }

        获取物品颜色() {
          return localCellItemColor($game, this);
        }
        static {
          registerCellViewType(this);
        }
      },
    );
  });
}
