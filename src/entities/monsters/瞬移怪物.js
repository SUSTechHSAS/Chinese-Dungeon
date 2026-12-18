/**
 * entities/monsters/瞬移怪物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../application/entity-content-context.js';
import { getLocalMonsterSpecialMovementPorts } from '../../application/monster-special-movement.js';
import {
  attackTeleportMonster,
  damageTeleportMonster,
  moveTeleportMonster,
  teleportMonsterEscape,
  teleportMonsterTo,
} from '../../features/monsters/special-movement.js';
export const id = 'entities/monsters/瞬移怪物';

export function install($game) {
  // Original statement 313, HTML line 17276
  $game.addInitializer(313, function () {
    $game.initialize(
      '瞬移怪物',
      class 瞬移怪物 extends entityContent($game).types.怪物 {
        constructor(配置 = {}) {
          super({
            图标: entityContent($game).state.render.图标映射.瞬移怪物,
            类型: '瞬移怪物',
            基础生命值: 25 + (配置.强化 ? 15 : 0),
            基础攻击力: 2 + (配置.强化 ? 3 : 0),
            移动率: 0.85,
            掉落物: new (entityContent($game).types.跃迁卷轴)({
              数量: 1,
              强化: 配置.强化 ?? false,
            }),
            掉落概率: 0.4,
            基础攻击范围: 2,
            受伤冻结回合: 0, // 受伤不冻结，可能直接瞬移走
            ...配置,
          });
          this.瞬移几率 = 配置.瞬移几率 ?? 0.6 + (配置.强化 ? 0.2 : 0);
          this.受击瞬移几率 = 配置.受击瞬移几率 ?? 0.4 + (配置.强化 ? 0.2 : 0);
        }

        尝试移动(actor) {
          const ports = getLocalMonsterSpecialMovementPorts($game).teleport;
          return moveTeleportMonster(
            actor,
            this,
            ports,
            () => super.尝试移动(actor),
            (...args) => this.瞬移到(...args),
          );
        }

        尝试攻击(actor) {
          return attackTeleportMonster(actor, this, getLocalMonsterSpecialMovementPorts($game).teleport);
        }

        瞬移到(目标X, 目标Y, 范围) {
          const ports = getLocalMonsterSpecialMovementPorts($game).teleport;
          return teleportMonsterTo(ports.actor, this, 目标X, 目标Y, 范围, ports);
        }
        瞬移逃跑() {
          const ports = getLocalMonsterSpecialMovementPorts($game).teleport;
          return teleportMonsterEscape(ports.actor, this, ports);
        }

        受伤(伤害, 来源 = null) {
          const ports = getLocalMonsterSpecialMovementPorts($game).teleport;
          return damageTeleportMonster(
            ports.actor,
            this,
            伤害,
            来源,
            ports,
            (...args) => super.受伤(...args),
            () => this.瞬移逃跑(),
          );
        }
      },
    );
  });
}
