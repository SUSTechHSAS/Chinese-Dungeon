import { entityContent } from '../../application/entity-content-context.js';
import { restoreTemporaryWallForRuntime } from '../../application/temporary-wall-timer.js';
import { updateTemporaryWallTimer } from '../../features/world/temporary-wall-timer.js';

/** entities/terrain/临时墙壁计时器: registrations grouped by their actual responsibility. */
export const id = 'entities/terrain/临时墙壁计时器';

export function install($game) {
  // Original statement 530, HTML line 37557
  $game.addInitializer(530, function () {
    $game.initialize(
      '临时墙壁计时器',
      class 临时墙壁计时器 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            名称: '不稳定的墙体',
            图标: '🧱',
            能否拾起: false,
            是否正常物品: false,
            是否为隐藏物品: true,
            阻碍怪物: true,
            数据: {
              倒计时: 25,
              爆炸时间: 25,
              原背景类型: 配置.原背景类型 ?? entityContent($game).data.单元格类型.走廊,
            },
          });
        }

        更新倒计时() {
          updateTemporaryWallTimer(this);
        }

        恢复墙壁() {
          restoreTemporaryWallForRuntime($game, this);
        }
      },
    );
  });
}
