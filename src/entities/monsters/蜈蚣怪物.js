/**
 * entities/monsters/蜈蚣怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { shouldTickWorldSurvivalMonster } from '../../application/world-survival-stone.js';
export const id = 'entities/monsters/蜈蚣怪物';
import {
  removeLocalCentipedeHead,
  settleLocalCentipedeHeadDamage,
  splitLocalCentipede,
  splitLocalCentipedeAtHalfHealth,
} from '../../application/monster-centipede-lifecycle.js';
import {
  findLocalCentipedePath,
  findLocalCentipedeSinglePath,
  isLocalCentipedeSelfCollision,
  moveLocalCentipede,
  reverseLocalCentipede,
} from '../../application/monster-centipede-movement.js';
import { attackLocalCentipede } from '../../application/monster-centipede-attack.js';
import {
  deferLocalCentipedeBody,
  generateLocalCentipedeColor,
  initializeLocalCentipedeBody,
} from '../../application/monster-centipede-formation.js';

export function install($game) {
  //TODO:专属掉落物
  // Original statement 286, HTML line 12111
  $game.addInitializer(286, function () {
    $game.initialize(
      '蜈蚣怪物',
      class 蜈蚣怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            基础生命值: 25 + (配置.强化 ? 15 : 0),
            ...配置,
            图标: entityContent($game).state.render.图标映射.蜈蚣怪物,
            类型: '蜈蚣怪物',
            基础攻击力: 6,
            移动率: 0.9,
            掉落物: new (entityContent($game).types.金币)({ 数量: 10 }),
            掉落概率: 0.8,
          });
          this.前置X = this.x;
          this.前置Y = this.y;

          this.朝向 = 配置.朝向 || 'W';
          this.长度 = 配置.长度 ?? 6 + (配置.强化 ? 2 : 0);
          this.身体部位 = 配置.身体部位 || [];
          this.是分裂体 = 配置.是分裂体 || false;
          this.存档ID = 配置.存档ID || `centipede_${entityContent($game).state.game.prng.call(void 0)}`;

          // Coordinate-less producers (maze/cage/room placement) choose the real head cell later.
          // Do not create segments until that placement has succeeded and registered the head.
          deferLocalCentipedeBody($game, this, 配置);
        }

        初始化身体部位() {
          return initializeLocalCentipedeBody($game, this);
        }
        getRandomHexColor() {
          return generateLocalCentipedeColor($game);
        }
        get 尾部() {
          return this.身体部位.length > 0 ? this.身体部位[this.身体部位.length - 1] : this;
        }

        _isSelfCollision(nextX, nextY, path, bodyParts) {
          return isLocalCentipedeSelfCollision($game, nextX, nextY, path, bodyParts);
        }

        _findSinglePath(startNode, endNode, bodyPartsForCollision) {
          return findLocalCentipedeSinglePath($game, this, startNode, endNode, bodyPartsForCollision);
        }

        寻找蜈蚣路径(目标) {
          return findLocalCentipedePath($game, this, 目标);
        }
        尝试攻击(actor) {
          return attackLocalCentipede($game, actor, this, () => super.尝试攻击(actor));
        }
        尝试移动(actor) {
          return moveLocalCentipede($game, actor, this);
        }

        反转() {
          return reverseLocalCentipede($game, this);
        }

        执行分裂(被摧毁部位) {
          splitLocalCentipede($game, this, 被摧毁部位);
        }

        受伤(伤害, 来源 = null) {
          // The base damage call can change HP and trigger death/loot before
          // lifecycle settlement; pause at ingress, not only at split cleanup.
          if (shouldTickWorldSurvivalMonster($game, this) === false) return;
          const 原始血量 = this.当前生命值;
          super.受伤(伤害, 来源);
          settleLocalCentipedeHeadDamage($game, this, 原始血量);
        }

        执行半血分裂() {
          splitLocalCentipedeAtHalfHealth($game, this);
        }

        移除自身() {
          removeLocalCentipedeHead($game, this);
        }
      },
    );
  });
}
