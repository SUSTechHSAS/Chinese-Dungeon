import { assertItemOwner } from '../items/ownership.js';

function requireExecutionPorts(transaction) {
  if (
    transaction?.actor == null ||
    typeof transaction.ports?.assertActor !== 'function' ||
    typeof transaction.ports?.spendEnergy !== 'function'
  )
    throw new TypeError('Recipe execution requires an explicit actor and capabilities');
  transaction.ports.assertActor(transaction.actor);
  return transaction;
}

function invokeActorCapability(transaction, name, ...args) {
  const execution = requireExecutionPorts(transaction);
  const capability = execution.ports[name];
  if (typeof capability !== 'function') throw new TypeError(`Missing recipe capability: ${name}`);
  return Reflect.apply(capability, undefined, [execution.actor, ...args]);
}

export const notifyRecipe = (transaction, ...args) => invokeActorCapability(transaction, 'notify', ...args);
export const collectRecipeItem = (transaction, item, direct) =>
  invokeActorCapability(transaction, 'collectItem', item, direct);
export const destroyRecipeItem = (transaction, id, direct) =>
  invokeActorCapability(transaction, 'destroyItem', id, direct);
export const removeRecipeFusionSlot = (transaction, index) =>
  invokeActorCapability(transaction, 'removeFusionSlot', index);
export const placeRecipeItem = (transaction, item, x, y) =>
  invokeActorCapability(transaction, 'placeItem', item, x, y);
export const logRecipe = (transaction, ...args) => invokeActorCapability(transaction, 'log', ...args);
export const enchantRecipeScroll = (transaction, scroll, item) =>
  invokeActorCapability(transaction, 'enchantScroll', scroll, item);

export function payRecipeEnergy(transaction, cost) {
  const execution = requireExecutionPorts(transaction);
  if (execution.ports.spendEnergy(execution.actor, cost)) return true;
  notifyRecipe(execution, `能量不足！需要 ${cost} 点能量。`, '错误');
  return false;
}

export function rejectRecipeCollection(transaction, refund) {
  const execution = requireExecutionPorts(transaction);
  notifyRecipe(execution, '融合失败：无法将产物放入背包！', '错误');
  if (refund !== undefined) invokeActorCapability(execution, 'refundEnergy', refund);
  return false;
}

export function collectRecipeEntries(recipeCapabilities, actor) {
  recipeCapabilities.assertActor(actor);
  const entries = [];
  for (let i = 0; i < 4; i++) {
    const 物品实例 = recipeCapabilities.fusion.items[i];
    if (物品实例) {
      assertItemOwner(actor, 物品实例);
      if (物品实例 instanceof recipeCapabilities.types.金币) {
        if (recipeCapabilities.fusion.goldQuantities[i] > 0) {
          entries.push({
            item: 物品实例,
            quantityInSlot: recipeCapabilities.fusion.goldQuantities[i],
          });
        }
      } else {
        entries.push({ item: 物品实例, quantityInSlot: 物品实例.堆叠数量 });
      }
    }
  }
  return entries;
}

export function assertRecipeInputOwners(actor, items) {
  for (const item of items) if (item) assertItemOwner(actor, item);
}

export function commitRecipeConsumption(recipeCapabilities, transaction) {
  const { originalFusionSlotItems, consumedItemSymbols } = transaction;
  for (let i = 0; i < 4; i++) {
    const 物品实例 = originalFusionSlotItems[i];
    if (物品实例 && consumedItemSymbols.has(物品实例.唯一标识)) {
      if (!(物品实例 instanceof recipeCapabilities.types.金币)) {
        destroyRecipeItem(transaction, 物品实例.唯一标识, true);
      }
      recipeCapabilities.fusion.items[i] = null;
      if (物品实例 instanceof recipeCapabilities.types.金币) recipeCapabilities.fusion.goldQuantities[i] = 0;
    }
  }
}
