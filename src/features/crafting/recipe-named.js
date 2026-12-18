import {
  collectRecipeItem,
  notifyRecipe,
  payRecipeEnergy,
  rejectRecipeCollection,
} from './recipe-operations.js';

import { equipmentMerge, buffFusion, isEquipmentFusionItem } from './recipe-equipment.js';

/**
 * A named recipe builds a fresh output. When that output is equipment, carry the affixes and
 * enchantments of every equipment input over to it: v1535 discarded them, so for example fusing two
 * affixed 钢制长剑 into the strengthened 钢制长剑 silently lost all of their 词条.
 */
function carryEquipmentAffixes(recipeCapabilities, output, inputs) {
  if (!isEquipmentFusionItem(recipeCapabilities, output)) return;
  const sources = inputs.filter((item) => item && isEquipmentFusionItem(recipeCapabilities, item));
  if (sources.length === 0) return;
  const buffs = sources.reduce(
    (merged, item) =>
      recipeCapabilities.rules.buffs.合并Buff列表.call(void 0, merged, item.自定义数据.get('fusedBuffs')),
    output.自定义数据.get('fusedBuffs') || [],
  );
  if (buffs.length > 0) output.自定义数据.set('fusedBuffs', buffs);
  const enchantments = sources.reduce(
    (merged, item) =>
      recipeCapabilities.rules.buffs.合并附魔列表.call(void 0, merged, item.自定义数据.get('附魔')),
    output.自定义数据.get('附魔') || [],
  );
  if (enchantments.length > 0) output.自定义数据.set('附魔', enchantments);
}

export const namedRecipe = Object.freeze({
  id: '命名配方',
  acceptsSelection(recipeCapabilities) {
    return (
      recipeCapabilities.fusion.selectedRecipe &&
      typeof recipeCapabilities.fusion.selectedRecipe === 'object' &&
      recipeCapabilities.fusion.selectedRecipe !== equipmentMerge.id &&
      recipeCapabilities.fusion.selectedRecipe !== buffFusion.id
    );
  },
  preview(recipeCapabilities, { 配方, 输出类构造器, 融合槽物品实例列表 }) {
    const 输出配置 = 配方.输出配置 ? { ...配方.输出配置 } : {};
    const 输入物品是否有不可破坏 = 融合槽物品实例列表.some((item) => item.自定义数据?.get('不可破坏'));
    recipeCapabilities.fusion.result = new 输出类构造器(输出配置);
    recipeCapabilities.fusion.result.堆叠数量 = 配方.输出数量 || 1;
    recipeCapabilities.fusion.result.唯一标识 = Symbol('FusionRecipePreview_' + recipeCapabilities.now());
    if (输入物品是否有不可破坏) {
      recipeCapabilities.fusion.result.自定义数据.set('不可破坏', true);
    }
    carryEquipmentAffixes(recipeCapabilities, recipeCapabilities.fusion.result, 融合槽物品实例列表);
    recipeCapabilities.fusion.selectedRecipe = 配方;
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const 配方 = recipeCapabilities.fusion.selectedRecipe;
    const recipeEnergyCost = 5 * 配方.输入.length;
    if (!payRecipeEnergy(transaction, recipeEnergyCost)) return false;

    const 实际输出物品 = recipeCapabilities.rules.cloning.克隆物品.call(
      void 0,
      recipeCapabilities.fusion.result,
    );
    if (collectRecipeItem(transaction, 实际输出物品, true)) {
      const tempFusionItems = [...originalFusionSlotItems];
      配方.输入.forEach((requiredName) => {
        const foundIndex = tempFusionItems.findIndex((item) => item && item.名称 === requiredName);
        if (foundIndex !== -1) {
          const itemToConsume = tempFusionItems.splice(foundIndex, 1)[0];
          consumedItemSymbols.add(itemToConsume.唯一标识);
        }
      });
      notifyRecipe(transaction, `成功融合出 ${实际输出物品.获取名称()}！`, '成功');
    } else {
      return rejectRecipeCollection(transaction, recipeEnergyCost);
    }

    return true;
  },
});
