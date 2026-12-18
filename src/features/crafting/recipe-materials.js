import {
  collectRecipeItem,
  notifyRecipe,
  payRecipeEnergy,
  rejectRecipeCollection,
} from './recipe-operations.js';

export const glassToIron = Object.freeze({
  id: '玻璃铁器转化融合',
  preview(recipeCapabilities, { glassItem }) {
    recipeCapabilities.fusion.selectedRecipe = glassToIron.id;
    recipeCapabilities.fusion.result = recipeCapabilities.rules.cloning.克隆物品.call(void 0, glassItem);
    recipeCapabilities.fusion.result.材质 = recipeCapabilities.data.materials.铁质;
    recipeCapabilities.fusion.result.唯一标识 = Symbol('GlassToIronPreview_' + recipeCapabilities.now());
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const glassItem = originalFusionSlotItems.find(
      (item) => item && item.材质 === recipeCapabilities.data.materials.玻璃,
    );
    const rustedIronItem = originalFusionSlotItems.find(
      (item) =>
        item && item.材质 === recipeCapabilities.data.materials.铁质 && item.自定义数据.get('锈蚀度') > 0,
    );

    if (!glassItem || !rustedIronItem) {
      notifyRecipe(transaction, '融合错误：找不到所需材料！', '错误');
      return false;
    }

    const energyCost = 15;
    if (!payRecipeEnergy(transaction, energyCost)) return false;

    const 产物 = recipeCapabilities.rules.cloning.克隆物品.call(void 0, glassItem);
    产物.材质 = recipeCapabilities.data.materials.铁质;
    产物.是否隐藏 = false;

    if (collectRecipeItem(transaction, 产物, true)) {
      consumedItemSymbols.add(glassItem.唯一标识);
      consumedItemSymbols.add(rustedIronItem.唯一标识);
      notifyRecipe(transaction, `${glassItem.获取名称()} 成功转化为铁质！`, '成功');
    } else {
      return rejectRecipeCollection(transaction, energyCost);
    }

    return true;
  },
});

export const woodConversion = Object.freeze({
  id: '木材转化融合',
  aliases: Object.freeze(['铁器锈蚀融合']),
  acceptsSelection(recipeCapabilities) {
    return (
      recipeCapabilities.fusion.selectedRecipe === woodConversion.id ||
      recipeCapabilities.fusion.selectedRecipe === woodConversion.aliases[0]
    );
  },
  preview(recipeCapabilities) {
    recipeCapabilities.fusion.selectedRecipe = woodConversion.id;
    recipeCapabilities.fusion.result = recipeCapabilities.rules.cloning.克隆物品.call(
      void 0,
      recipeCapabilities.fusion.items[0],
    );
    recipeCapabilities.fusion.result.唯一标识 = Symbol('MaterialChangePreview_' + recipeCapabilities.now());
    recipeCapabilities.fusion.result.材质 = recipeCapabilities.data.materials.普通;
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const energyCost = 10;
    if (!payRecipeEnergy(transaction, energyCost)) return false;
    const 产物 = recipeCapabilities.rules.cloning.克隆物品.call(void 0, recipeCapabilities.fusion.result);
    if (collectRecipeItem(transaction, 产物, true)) {
      originalFusionSlotItems.forEach((item) => {
        if (item) consumedItemSymbols.add(item.唯一标识);
      });
      notifyRecipe(transaction, `${产物.获取名称()} 转化成功！`, '成功');
    } else {
      return rejectRecipeCollection(transaction, energyCost);
    }

    return true;
  },
});
