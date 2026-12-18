import { requireLocalScrollWorkflow, linkLocalScrollWorkflow } from './item-scrolls.js';
import { getItemOwner } from '../features/items/ownership.js';
import { createEnchantmentScope } from '../features/enchantments/workflow-scope.js';
import {
  configureMasterTemporaryClose,
  showMasterEnchantmentChoices,
} from '../ui/enchantments/choice-dialog.js';
import {
  markEnchantmentSuccess,
  beginEnchantmentClose,
  removeEnchantmentDialog,
} from '../ui/enchantments/equipment-dialog.js';
import { getLocalActor } from './actor-directory.js';
import { beginWorldActorScrollInteraction } from './world-actor-scroll-interactions.js';
import { hasWorldActorScrollBinding } from './world-actor-scrolls.js';

export function useEnchantmentScrollForRuntime(item, runtime, kind, local) {
  const owner = getItemOwner(item);
  if (owner && owner !== getLocalActor(runtime)) {
    if (!hasWorldActorScrollBinding(runtime, item))
      throw new TypeError('Enchantment workflow requires this runtime local actor');
    return beginWorldActorScrollInteraction(runtime, item, kind);
  }
  if (
    !owner &&
    hasWorldActorScrollBinding(runtime, item) &&
    getLocalActor(runtime).inventory.get(item.唯一标识) !== item
  )
    return false;
  return local();
}

const cache = new WeakMap();
function localEnchantmentContext(runtime) {
  if (!cache.has(runtime))
    cache.set(runtime, {
      actor: getLocalActor(runtime),
      ports: {
        get initialEnergy() {
          return runtime.state.game.自定义全局设置.初始能量值;
        },
        view: {
          get document() {
            return runtime.platform.document;
          },
          get dom() {
            return runtime.dom;
          },
        },
        effects: {
          getMethod: (_actor, item, method) => item[method],
          getNotify: () => runtime.rules.notifications.显示通知,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
          getDestroy: () => runtime.rules.inventory.处理销毁物品,
          getHud: () => runtime.rules.input.触发HUD显示,
          getRandom: () => runtime.state.game.prng,
          getSchedule: () => runtime.platform.setTimeout,
          getTemporaryType: () => runtime.types.附魔卷轴,
          getLinkTemporary: () => linkLocalScrollWorkflow,
          getMarkSuccess: () => markEnchantmentSuccess,
          getBeginClose: () => beginEnchantmentClose,
          getRemove: () => removeEnchantmentDialog,
          getConfigureTemporaryClose: () => configureMasterTemporaryClose,
          getShowChoices: () => showMasterEnchantmentChoices,
        },
      },
    });
  return cache.get(runtime);
}
/** Assemble this runtime's local workflow only; item-bound foreign domains are never providers. */
export function resolveEnchantmentContext(item, runtime) {
  const actor = getLocalActor(runtime);
  const owner = getItemOwner(item);
  if (owner && owner !== actor) throw new TypeError('Enchantment workflow requires this runtime local actor');
  if (!owner) requireLocalScrollWorkflow(item, '附魔工作流');
  const context = localEnchantmentContext(runtime);
  const scope = createEnchantmentScope(item, context, owner);
  scope.check();
  return scope;
}
