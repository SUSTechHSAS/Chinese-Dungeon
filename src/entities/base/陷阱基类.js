import { entityContent } from '../../application/entity-content-context.js';
import { triggerTrapCollectionForRuntime } from '../../application/trap-lifecycle.js';
import { updateTrapCooldown } from '../../features/world/trap-lifecycle.js';

/**
 * entities/base/陷阱基类
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/base/陷阱基类';

export function install($game) {
  // Original statement 415, HTML line 28722
  $game.addInitializer(415, function () {
    $game.initialize(
      '陷阱基类',
      class 陷阱基类 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          // 先准备好数据
          const 基础数据 = {
            已触发: false,
            冷却回合: 3 + Math.floor(entityContent($game).state.game.prng.call(void 0) * 2),
            冷却剩余: 0,
            ...配置.数据,
          };

          super({
            类型: '陷阱',
            能否拾起: true,
            是否正常物品: false,
            阻碍怪物: false,
            // 核心修改：在父类构造时就根据数据决定图标
            是否为隐藏物品: true,
            颜色索引: 4,
            图标: 配置.激活后图标 || 'V',
            ...配置,
            数据: 基础数据,
          });

          // 将激活后的图标也存入自定义数据，以便后续使用
          this.自定义数据.set('激活后图标', 配置.激活后图标 || 'V');

          // Construction can precede placement (including rejected drops).
          if ($game.players?.localIsObserver && $game.types.隐形虫洞陷阱 && this instanceof $game.types.隐形虫洞陷阱)
            return;
          if (!entityContent($game).state.world.所有计时器.some((t) => t.唯一标识 === this.唯一标识)) {
            if (entityContent($game).state.game.游戏状态 === '地图编辑器') {
              if (配置?.玩家放置) this.玩家放置 = 配置?.玩家放置;
              return;
            }
            entityContent($game).state.world.所有计时器.push(this);
          }
        }

        当被收集(进入者, actor = null) {
          return triggerTrapCollectionForRuntime($game, this, 进入者, actor);
        }

        更新倒计时() {
          updateTrapCooldown(this);
        }

        触发效果(触发者, actor) {}

        使用() {
          return false;
        }
      },
    );
  });
}
