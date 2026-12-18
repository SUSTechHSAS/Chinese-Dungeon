import { weaponName, weaponTooltip } from '../../ui/items/weapon-presentation.js';
import { standardHitEnchantments, triggerHitEnchantments } from '../../features/enchantments/on-hit.js';
import { getItemOwner } from '../../features/items/ownership.js';
import { createItemWorkflowScope } from '../../features/items/workflow-scope.js';
import {
  registerWeaponMethods,
  withWeaponMethodDispatch,
  resolveWeaponContext,
} from '../../application/weapon-domain.js';
import { useWeapon } from '../../features/combat/weapon-execution.js';
import { findWeaponChainTargets, triggerWeaponChain } from '../../features/combat/weapon-chain.js';
import {
  getFinalWeaponAttackRange,
  getFinalWeaponCooldown,
  getWeaponAttackPower,
  getWeaponDurabilityCost,
} from '../../features/combat/weapon-stats.js';
import { getEntityType } from '../../application/entity-content-context.js';

/**
 * entities/base/武器类
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/base/武器类';

export function install($game) {
  const requirePorts = (weapon, context) => {
    const { ports } = context;
    if (getItemOwner(weapon)) {
      // Independent legacy phases may call target methods directly. An owned
      // instance must explicitly select actor-aware (or actor-neutral) methods.
      for (const name of ['getTargetDamage', 'getKnockbackMethod']) {
        if (typeof ports[name] !== 'function') {
          throw new TypeError(`Missing owned weapon port: ${name}`);
        }
      }
    }
    return context;
  };
  const contextFor = (weapon) => requirePorts(weapon, resolveWeaponContext(weapon, $game));
  const portsFor = (weapon) => contextFor(weapon).ports;
  const statsScopeFor = (weapon) => {
    const owner = getItemOwner(weapon);
    return createItemWorkflowScope(weapon, contextFor(weapon), owner, {
      ownershipError: 'Weapon belongs to another actor or changed execution context',
    });
  };
  const scopeFor = (weapon) => {
    const owner = getItemOwner(weapon);
    return withWeaponMethodDispatch(
      createItemWorkflowScope(weapon, contextFor(weapon), owner, {
        ownershipError: 'Weapon belongs to another actor or changed execution context',
      }),
      $game,
    );
  };
  const continueWithScope =
    (implementation) =>
    (scope, ...args) => {
      requirePorts(scope.item, scope);
      scope.check();
      return implementation(scope, ...args);
    };
  // Original statement 326, HTML line 19481
  $game.addInitializer(326, function () {
    $game.initialize(
      '武器类',
      class 武器类 extends getEntityType($game, '物品') {
        constructor(配置 = {}) {
          super({
            类型: '武器',
            名称: 配置.名称 || '铁剑',
            图标: 配置.图标 || '⚔️',
            品质: 配置.品质 || 1,
            颜色索引: 配置.品质 - 1 || 0,
            堆叠数量: 配置.堆叠数量 || 1,
            最大堆叠数量: 配置.最大堆叠数量 || 1,
            效果描述: 配置.效果描述 || null,
            强化: 配置.强化 || false,
            ...配置,
            数据: {
              基础攻击力: 配置.基础攻击力 ?? 3,
              冷却回合: 配置.冷却回合 || 1,
              冷却剩余: 0,
              攻击范围: 配置.攻击范围 ?? 1,
              耐久: 配置.耐久 || 30,
              原耐久: 配置.耐久 || 30,
              不可破坏: 配置.不可破坏 || false,
              攻击目标数: 配置.攻击目标数 ?? 1,
              附魔: 配置.附魔 || [],
              fusedBuffs: 配置.fusedBuffs || [],
              ...配置.数据,
            },
          });
        }
        get 最终攻击范围() {
          return getFinalWeaponAttackRange(this, statsScopeFor(this));
        }
        get 最终冷却回合() {
          return getFinalWeaponCooldown(this, statsScopeFor(this));
        }

        使用(目标怪物列表, 目标路径, 调用者) {
          return useWeapon(scopeFor(this), 目标怪物列表, 目标路径, 调用者);
        }

        触发通用附魔(目标怪物列表) {
          const scope = scopeFor(this);
          triggerHitEnchantments(this, 目标怪物列表, standardHitEnchantments, scope.ports, scope);
        }
        触发连锁(当前目标, 连锁距离, 已攻击过的怪物 = []) {
          return triggerWeaponChain(scopeFor(this), 当前目标, 连锁距离);
        }
        寻找连锁目标(中心怪物, 连锁距离, 已攻击过的怪物) {
          return findWeaponChainTargets(scopeFor(this), 中心怪物, 连锁距离, 已攻击过的怪物);
        }

        获取提示() {
          const ports = portsFor(this);
          return weaponTooltip(this, super.获取提示(), () => ports.getIron());
        }

        获取名称() {
          const ports = portsFor(this);
          return weaponName(this, ports.getBaseItemName());
        }

        get 攻击力() {
          return getWeaponAttackPower(this, statsScopeFor(this));
        }
        get 耐久消耗() {
          return getWeaponDurabilityCost(this, statsScopeFor(this));
        }

        static {
          registerWeaponMethods($game, this, {
            使用: continueWithScope(useWeapon),
            触发通用附魔: continueWithScope((scope, targets) => {
              triggerHitEnchantments(scope.item, targets, standardHitEnchantments, scope.ports, scope);
            }),
            触发连锁: continueWithScope(triggerWeaponChain),
            寻找连锁目标: continueWithScope(findWeaponChainTargets),
          });
        }
      },
    );
  });
}
