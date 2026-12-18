import { entityContent } from '../../application/entity-content-context.js';
import { addLocalPlayerMonsterDropBuffsForRuntime } from '../../application/monster-drop-buffs.js';
import { getLocalGhostNavigationPorts } from '../../application/monster-ghost-navigation.js';
import {
  canGhostMoveTo,
  findGhostTargetPath,
  isGhostPositionLegal,
  planGhostMovement,
} from '../../features/monsters/ghost-navigation.js';
/**
 * entities/monsters/幽灵怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/monsters/幽灵怪物';

export function install($game) {
  // Original statement 283, HTML line 11813
  $game.addInitializer(283, function () {
    $game.initialize(
      '幽灵怪物',
      class 幽灵怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.幽灵仆从,
            基础生命值: 15 + (配置.强化 ? 10 : 0),
            基础攻击力: 4 + (配置.强化 ? 2 : 0),
            移动率: 0.8,
            掉落概率: 0.1,
            掉落物: new (entityContent($game).types.灵能盾牌)({}),
            基础攻击范围: 1,
            跟踪距离: 30,
            受伤冻结回合: 1,
            ...配置,
          });
          if (this.掉落物) {
            addLocalPlayerMonsterDropBuffsForRuntime($game, this.掉落物);
          }
        }

        检查移动可行性(fromX, fromY, toX, toY) {
          return canGhostMoveTo(this, fromX, fromY, toX, toY, getLocalGhostNavigationPorts($game));
        }

        规划移动路径() {
          return planGhostMovement(this);
        }

        位置合法(x, y) {
          return isGhostPositionLegal(this, x, y, getLocalGhostNavigationPorts($game));
        }

        计算目标路径(目标X, 目标Y) {
          return findGhostTargetPath(this, 目标X, 目标Y, getLocalGhostNavigationPorts($game));
        }

        计算路径(目标X, 目标Y) {
          return this.计算目标路径(目标X, 目标Y);
        }
      },
    );
  });
}
