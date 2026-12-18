import { resolveArmorScope } from '../features/combat/armor-domain.js';
import { findArmorCharge } from '../features/combat/armor-special-effects.js';
import { formatLightningPendantTooltip } from '../ui/items/armor-tooltips.js';
import { getLocalActor } from './actor-directory.js';

const localScopes = new WeakMap();

function armorData(runtime) {
  const data = {};
  for (const [name, key] of [
    ['buffTypes', '融合Buff类型'],
    ['effectNames', '效果名称编号映射'],
    ['effectColors', '效果颜色编号映射'],
    ['cellTypes', '单元格类型'],
  ])
    Object.defineProperty(data, name, { get: () => runtime.data[key] });
  return data;
}

function armorTypes(runtime) {
  const types = {};
  for (const [name, key] of [
    ['monster', '怪物'],
    ['cactus', '仙人掌怪物'],
  ]) {
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  }
  return types;
}

function armorWorld(runtime) {
  return {
    get dungeon() {
      return runtime.state.world.地牢;
    },
  };
}

/**
 * The armor domain ports of another player's body (application/world-actor-capabilities.js):
 * its armor wears, breaks and reacts for that player; `effects` and `status` are that player's.
 */
export function createActorArmorPorts(runtime, effects, status) {
  return {
    world: armorWorld(runtime),
    data: armorData(runtime),
    types: armorTypes(runtime),
    effects,
    status,
  };
}

function localArmorScope(runtime) {
  if (!localScopes.has(runtime)) {
    localScopes.set(runtime, {
      actor: getLocalActor(runtime),
      ports: {
        world: armorWorld(runtime),
        data: armorData(runtime),
        types: armorTypes(runtime),
        effects: {
          getRandom: () => runtime.state.game.prng,
          getLog: () => runtime.rules.notifications.添加日志,
          getNotify: () => runtime.rules.notifications.显示通知,
          getShowHUD: () => runtime.rules.input.触发HUD显示,
          getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
          getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
          getItemName: (_actor, item) => item.获取名称,
          getTargetDamage: (_actor, target) => target.受伤,
          getDamageActor: () => runtime.rules.combat.伤害玩家,
          getRender: () => runtime.rules.renderer.绘制,
        },
      },
      getStatusType: () => runtime.types.状态效果,
    });
  }
  return localScopes.get(runtime);
}

/** Private single-player compatibility bridge. Bound instances never receive its local callbacks. */
export function resolveArmorContext(item, runtime) {
  return resolveArmorScope(item, () => localArmorScope(runtime));
}

export function getLightningPendantTooltipForRuntime(runtime, item, getBaseTooltip) {
  return formatLightningPendantTooltip(item, getBaseTooltip, () => {
    const { actor } = resolveArmorContext(item, runtime);
    return findArmorCharge(actor, item);
  });
}
