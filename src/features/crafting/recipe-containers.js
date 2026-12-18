import {
  collectRecipeItem,
  logRecipe,
  notifyRecipe,
  payRecipeEnergy,
  placeRecipeItem,
  rejectRecipeCollection,
} from './recipe-operations.js';

function createPotionCarrierConfiguration(potion, carrier) {
  return {
    药水名称: potion.名称,
    药水效果: potion.自定义数据.get('效果类型'),
    药水颜色: potion.获取药水颜色(),
    药水图标: potion.图标,
    药水持续: potion.持续时间,
    药水强度: potion.强度,
    品质: Math.max(carrier.品质, potion.品质),
    强化: carrier.强化 || potion.强化,
    颜色索引: potion.颜色索引,
  };
}

// Only potion carriers share this transaction. Equipment merging and bucket
// returns deliberately keep their different consumption/refund policies.
function collectPotionCarrier(recipeCapabilities, transaction, carrier, potion, cost) {
  if (!payRecipeEnergy(transaction, cost)) return false;
  const result = recipeCapabilities.rules.cloning.克隆物品.call(void 0, recipeCapabilities.fusion.result);
  if (!collectRecipeItem(transaction, result, true)) return rejectRecipeCollection(transaction, cost);
  transaction.consumedItemSymbols.add(carrier.唯一标识);
  transaction.consumedItemSymbols.add(potion.唯一标识);
  notifyRecipe(transaction, `成功融合出 ${result.获取名称()}！`, '成功');
  return true;
}

export const quenching = Object.freeze({
  id: '岩浆淬火',
  preview(recipeCapabilities, { 武器实例 }) {
    recipeCapabilities.fusion.selectedRecipe = quenching.id;
    recipeCapabilities.fusion.result = recipeCapabilities.rules.cloning.克隆物品.call(void 0, 武器实例);
    const buffs = recipeCapabilities.fusion.result.自定义数据.get('fusedBuffs') || [];
    const uses = 10 + (武器实例.强化 ? 5 : 0);
    const existingBuff = buffs.find((b) => b.type === recipeCapabilities.data.fusionBuffTypes.火焰伤害);
    if (existingBuff) {
      existingBuff.value = Math.min(0.9, existingBuff.value + 0.5);
      existingBuff.usesLeft = (existingBuff.usesLeft || 0) + uses;
    } else {
      buffs.push({
        type: recipeCapabilities.data.fusionBuffTypes.火焰伤害,
        value: 0.5 + (武器实例.强化 ? 0.2 : 0),
        usesLeft: uses,
      });
    }
    recipeCapabilities.fusion.result.自定义数据.set('fusedBuffs', buffs);
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const 武器实例 = originalFusionSlotItems.find((item) => item instanceof recipeCapabilities.types.武器类);
    const 岩浆桶实例 = originalFusionSlotItems.find(
      (item) => item instanceof recipeCapabilities.types.岩浆桶,
    );
    if (!武器实例 || !岩浆桶实例) return false;

    const energyCost = 20;
    if (!payRecipeEnergy(transaction, energyCost)) return false;

    const 淬火后武器 = recipeCapabilities.rules.cloning.克隆物品.call(
      void 0,
      recipeCapabilities.fusion.result,
    );
    if (collectRecipeItem(transaction, 淬火后武器, true)) {
      consumedItemSymbols.add(武器实例.唯一标识);
      consumedItemSymbols.add(岩浆桶实例.唯一标识);
      const newBucket = new recipeCapabilities.types.空桶({ 强化: 岩浆桶实例.强化 });
      collectRecipeItem(transaction, newBucket, true);
      notifyRecipe(transaction, `${武器实例.获取名称()} 已被岩浆淬火！`, '成功');
    } else {
      return rejectRecipeCollection(transaction, energyCost);
    }

    return true;
  },
});

export const dilution = Object.freeze({
  id: '药水稀释',
  preview(recipeCapabilities, { 药水实例 }) {
    recipeCapabilities.fusion.selectedRecipe = dilution.id;
    recipeCapabilities.fusion.result = recipeCapabilities.rules.cloning.克隆物品.call(void 0, 药水实例);
    const 新品质 = Math.max(1, 药水实例.品质 - 1);
    recipeCapabilities.fusion.result.品质 = 新品质;
    recipeCapabilities.fusion.result.颜色索引 = 新品质 - 1;
    recipeCapabilities.fusion.result.自定义数据.set(
      '效果强度',
      Math.max(recipeCapabilities.fusion.result.自定义数据.get('效果强度') - 1, 1),
    );
    recipeCapabilities.fusion.result.强化 = false;
    const 原持续时间 = 药水实例.自定义数据.get('基础持续时间') || 3;
    recipeCapabilities.fusion.result.自定义数据.set('基础持续时间', 原持续时间 + 5 + (药水实例.强化 ? 3 : 0));
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const 药水实例 = originalFusionSlotItems.find((item) => item instanceof recipeCapabilities.types.药水类);
    const 水桶实例 = originalFusionSlotItems.find((item) => item instanceof recipeCapabilities.types.水桶);
    if (!药水实例 || !水桶实例) return false;

    const energyCost = 10;
    if (!payRecipeEnergy(transaction, energyCost)) return false;

    const 稀释后药水 = recipeCapabilities.rules.cloning.克隆物品.call(
      void 0,
      recipeCapabilities.fusion.result,
    );
    if (collectRecipeItem(transaction, 稀释后药水, true)) {
      consumedItemSymbols.add(药水实例.唯一标识);
      consumedItemSymbols.add(水桶实例.唯一标识);
      const newBucket = new recipeCapabilities.types.空桶({ 强化: 水桶实例.强化 });
      collectRecipeItem(transaction, newBucket, true);
      notifyRecipe(transaction, `${药水实例.名称} 已被稀释！`, '成功');
    } else {
      return rejectRecipeCollection(transaction, energyCost);
    }

    return true;
  },
});

export const potionBucket = Object.freeze({
  id: '药水桶融合',
  preview(recipeCapabilities, { 血水桶实例, 药水实例 }) {
    recipeCapabilities.fusion.selectedRecipe = potionBucket.id;
    recipeCapabilities.fusion.result = new recipeCapabilities.types.药水桶({
      ...createPotionCarrierConfiguration(药水实例, 血水桶实例),
      数据: {
        耐久: 血水桶实例.自定义数据.get('耐久'),
        原耐久: 血水桶实例.自定义数据.get('原耐久'),
      },
    });
    recipeCapabilities.fusion.result.唯一标识 = Symbol('PotionBucketPreview_' + recipeCapabilities.now());
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const 血水桶实例 = originalFusionSlotItems.find(
      (item) => item instanceof recipeCapabilities.types.血水桶,
    );
    const 药水实例 = originalFusionSlotItems.find((item) => item instanceof recipeCapabilities.types.药水类);

    if (!血水桶实例 || !药水实例) {
      notifyRecipe(transaction, '融合错误：找不到血水桶或药水！', '错误');
      return false;
    }

    return collectPotionCarrier(recipeCapabilities, transaction, 血水桶实例, 药水实例, 15);
  },
});

export const rusting = Object.freeze({
  id: '铁器生锈',
  preview(recipeCapabilities, { 铁武器实例 }) {
    recipeCapabilities.fusion.selectedRecipe = rusting.id;
    recipeCapabilities.fusion.result = recipeCapabilities.rules.cloning.克隆物品.call(void 0, 铁武器实例);
    // 增加锈蚀度，如果有强化桶或强化武器，锈蚀更多（甚至可能直接加剧毒附魔，但这里仅增加数值）
    let 当前锈蚀 = recipeCapabilities.fusion.result.自定义数据.get('锈蚀度') || 0;
    const 增加锈蚀 = Math.ceil(铁武器实例.攻击力 * 0.2);
    recipeCapabilities.fusion.result.自定义数据.set('锈蚀度', 当前锈蚀 + 增加锈蚀);

    return { rustIncrease: 增加锈蚀 };
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const 武器实例 = originalFusionSlotItems.find((item) => item instanceof recipeCapabilities.types.武器类);
    const 水桶实例 = originalFusionSlotItems.find((item) => item instanceof recipeCapabilities.types.水桶);
    if (!武器实例 || !水桶实例) return false;

    const energyCost = 10;
    if (!payRecipeEnergy(transaction, energyCost)) return false;

    const 生锈武器 = recipeCapabilities.rules.cloning.克隆物品.call(void 0, recipeCapabilities.fusion.result);

    // 尝试收集结果
    if (collectRecipeItem(transaction, 生锈武器, true)) {
      consumedItemSymbols.add(武器实例.唯一标识);
      consumedItemSymbols.add(水桶实例.唯一标识);

      // 返还空桶
      const newBucket = new recipeCapabilities.types.空桶({ 强化: 水桶实例.强化 });
      if (!collectRecipeItem(transaction, newBucket, true)) {
        // 如果背包满无法获得空桶，丢在地上
        placeRecipeItem(transaction, newBucket, transaction.actor.position.x, transaction.actor.position.y);
        notifyRecipe(transaction, '背包已满，空桶掉在了地上。', '信息');
      }

      notifyRecipe(transaction, `${武器实例.获取名称()} 遇水生锈了！`, '成功');
      logRecipe(transaction, `${武器实例.获取名称()} 的锈蚀度增加了。`, '信息');
    } else {
      return rejectRecipeCollection(transaction, energyCost);
    }

    return true;
  },
});

export const potionBomb = Object.freeze({
  id: '药水弹融合',
  preview(recipeCapabilities, { 炸弹实例, 药水实例 }) {
    recipeCapabilities.fusion.selectedRecipe = potionBomb.id;
    recipeCapabilities.fusion.result = new recipeCapabilities.types.药水弹(
      createPotionCarrierConfiguration(药水实例, 炸弹实例),
    );
    recipeCapabilities.fusion.result.唯一标识 = Symbol('PotionBombPreview_' + recipeCapabilities.now());
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const 炸弹实例 = originalFusionSlotItems.find(
      (item) =>
        item instanceof recipeCapabilities.types.炸弹 && !(item instanceof recipeCapabilities.types.药水弹),
    );
    const 药水实例 = originalFusionSlotItems.find((item) => item instanceof recipeCapabilities.types.药水类);

    if (!炸弹实例 || !药水实例) {
      notifyRecipe(transaction, '融合错误：找不到炸弹或药水！', '错误');
      return false;
    }

    return collectPotionCarrier(recipeCapabilities, transaction, 炸弹实例, 药水实例, 10);
  },
});

export const potionExtension = Object.freeze({
  id: '药水金币延长',
  preview(recipeCapabilities, { firstSlotItem, totalGold }) {
    const 新药水 = recipeCapabilities.rules.cloning.克隆物品.call(void 0, firstSlotItem);
    const 原基础持续 = 新药水.自定义数据.get('基础持续时间') || 3;
    const 延长回合 = totalGold;
    新药水.自定义数据.set('基础持续时间', 原基础持续 + 延长回合);
    新药水.效果描述 = (新药水.效果描述 || '').replace(/持续\s*\d+\s*回合/g, `持续 ${新药水.持续时间} 回合`);
    新药水.唯一标识 = Symbol('FusionPotionExtendPreview_' + recipeCapabilities.now());
    recipeCapabilities.fusion.result = 新药水;
    recipeCapabilities.fusion.selectedRecipe = potionExtension.id;
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols, consumedGoldQuantities } = transaction;
    const 药水实例 = originalFusionSlotItems.find((item) => item instanceof recipeCapabilities.types.药水类);
    if (!药水实例) {
      notifyRecipe(transaction, '融合错误：找不到药水！', '错误');
      return false;
    }

    let 总消耗金币数量 = 0;
    originalFusionSlotItems.forEach((item, index) => {
      if (
        item instanceof recipeCapabilities.types.金币 &&
        recipeCapabilities.fusion.goldQuantities[index] > 0
      ) {
        总消耗金币数量 += recipeCapabilities.fusion.goldQuantities[index];
        consumedGoldQuantities[index] = recipeCapabilities.fusion.goldQuantities[index];
      }
    });

    const potionExtendEnergyCost = 2 * 总消耗金币数量;
    if (!payRecipeEnergy(transaction, potionExtendEnergyCost)) return false;

    consumedItemSymbols.add(药水实例.唯一标识);
    originalFusionSlotItems.forEach((item, index) => {
      if (item instanceof recipeCapabilities.types.金币 && consumedGoldQuantities[index] > 0) {
        consumedItemSymbols.add(item.唯一标识);
      }
    });

    const 延长后的药水 = recipeCapabilities.rules.cloning.克隆物品.call(
      void 0,
      recipeCapabilities.fusion.result,
    );
    延长后的药水.唯一标识 = Symbol('ExtendedPotion_' + recipeCapabilities.now());
    延长后的药水.是否隐藏 = false;
    if (collectRecipeItem(transaction, 延长后的药水, true)) {
      notifyRecipe(transaction, `${延长后的药水.名称} 持续时间已延长！`, '成功');
    } else {
      return rejectRecipeCollection(transaction, potionExtendEnergyCost);
    }

    return true;
  },
});
