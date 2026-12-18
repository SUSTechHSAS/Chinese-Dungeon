import {
  collectRecipeItem,
  destroyRecipeItem,
  enchantRecipeScroll,
  notifyRecipe,
  payRecipeEnergy,
  rejectRecipeCollection,
  removeRecipeFusionSlot,
} from './recipe-operations.js';
import { isFusionEquipment } from './item-eligibility.js';

export function isEquipmentFusionItem(recipeCapabilities, item) {
  return isFusionEquipment(item, () => recipeCapabilities.types);
}

export const sharpening = Object.freeze({
  id: '磨刀石打磨',
  preview(recipeCapabilities, { 武器实例ForSharpen }) {
    recipeCapabilities.fusion.selectedRecipe = sharpening.id;
    recipeCapabilities.fusion.result = recipeCapabilities.rules.cloning.克隆物品.call(
      void 0,
      武器实例ForSharpen,
    );
    recipeCapabilities.fusion.result.唯一标识 = Symbol('SharpenPreview_' + recipeCapabilities.now());
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const 磨刀石实例 = originalFusionSlotItems.find(
      (item) => item instanceof recipeCapabilities.types.磨刀石,
    );
    const 武器实例 = originalFusionSlotItems.find((item) => item instanceof recipeCapabilities.types.武器类);
    const energyCost = 15;
    if (!payRecipeEnergy(transaction, energyCost)) return false;

    const buffs = 武器实例.自定义数据.get('fusedBuffs') || [];
    const buffUses = 20 + Math.floor(recipeCapabilities.random.prng.call(void 0) * 11);

    let attackBuff = buffs.find((b) => b.type === recipeCapabilities.data.fusionBuffTypes.磨刀石攻击加成);
    if (attackBuff) {
      attackBuff.value += 1;
      attackBuff.usesLeft = (attackBuff.usesLeft || 0) + buffUses;
    } else {
      buffs.push({
        type: recipeCapabilities.data.fusionBuffTypes.磨刀石攻击加成,
        value: 1,
        usesLeft: buffUses,
      });
    }

    let cooldownBuff = buffs.find((b) => b.type === recipeCapabilities.data.fusionBuffTypes.磨刀石冷却缩减);
    if (cooldownBuff) {
      cooldownBuff.value += 1;
      cooldownBuff.usesLeft = (cooldownBuff.usesLeft || 0) + buffUses;
    } else {
      buffs.push({
        type: recipeCapabilities.data.fusionBuffTypes.磨刀石冷却缩减,
        value: 1,
        usesLeft: buffUses,
      });
    }

    武器实例.自定义数据.set('fusedBuffs', buffs);
    if (武器实例.自定义数据.has('锈蚀度')) {
      武器实例.自定义数据.set('锈蚀度', 0);
      notifyRecipe(transaction, `${武器实例.获取名称()} 被成功打磨，锈迹斑斑的表面焕然一新！`, '成功');
    } else {
      notifyRecipe(transaction, `${武器实例.获取名称()} 被成功打磨！`, '成功');
    }
    磨刀石实例.自定义数据.set('耐久', 磨刀石实例.自定义数据.get('耐久') - 1);

    if (磨刀石实例.自定义数据.get('耐久') <= 0) {
      consumedItemSymbols.add(磨刀石实例.唯一标识);
    } else {
      removeRecipeFusionSlot(transaction, 0);
    }
    removeRecipeFusionSlot(transaction, 1);
    removeRecipeFusionSlot(transaction, 2);
    removeRecipeFusionSlot(transaction, 3);

    return true;
  },
});

export const enchanting = Object.freeze({
  id: '卷轴附魔融合',
  preview(recipeCapabilities, { 附魔卷轴实例, 目标物品实例, 附魔种类 }) {
    recipeCapabilities.fusion.selectedRecipe = enchanting.id;
    recipeCapabilities.fusion.result = recipeCapabilities.rules.cloning.克隆物品.call(void 0, 目标物品实例);
    const 输入物品是否有不可破坏 = [附魔卷轴实例, 目标物品实例].some((item) =>
      item.自定义数据?.get('不可破坏'),
    );
    if (输入物品是否有不可破坏) {
      recipeCapabilities.fusion.result.自定义数据.set('不可破坏', true);
    }

    return { enchantment: 附魔种类, scroll: 附魔卷轴实例 };
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const 附魔卷轴实例 = originalFusionSlotItems.find(
      (item) => item instanceof recipeCapabilities.types.附魔卷轴 && item.自定义数据.get('已解锁'),
    );
    const 目标物品原件 = originalFusionSlotItems.find(
      (item) =>
        item &&
        (item instanceof recipeCapabilities.types.武器类 ||
          item instanceof recipeCapabilities.types.防御装备类),
    );

    if (!附魔卷轴实例 || !目标物品原件) {
      notifyRecipe(transaction, '融合错误：找不到卷轴或目标物品！', '错误');
      return false;
    }

    const 输出物品 = recipeCapabilities.rules.cloning.克隆物品.call(void 0, 目标物品原件);
    const 附魔成功 = enchantRecipeScroll(transaction, 附魔卷轴实例, 输出物品);

    if (附魔成功) {
      recipeCapabilities.fusion.result = 输出物品;
      consumedItemSymbols.add(附魔卷轴实例.唯一标识);
      consumedItemSymbols.add(目标物品原件.唯一标识);
      输出物品.是否隐藏 = false;
      collectRecipeItem(transaction, 输出物品, true);
      附魔卷轴实例.可用次数 = (附魔卷轴实例.可用次数 === undefined ? 1 : 附魔卷轴实例.可用次数) - 1;
      if (附魔卷轴实例.可用次数 <= 0) {
        destroyRecipeItem(transaction, 附魔卷轴实例.唯一标识, true);
      }
      notifyRecipe(transaction, `${输出物品.获取名称()} 附魔成功！`, '成功');
    } else {
      notifyRecipe(transaction, '附魔失败！(能量不足或不兼容)', '错误');
      return false;
    }

    return true;
  },
});

export const equipmentMerge = Object.freeze({
  id: '装备融合',
  preview(recipeCapabilities, { item1, item2 }) {
    recipeCapabilities.fusion.result = recipeCapabilities.rules.cloning.克隆物品.call(void 0, item1);
    recipeCapabilities.fusion.result.唯一标识 = Symbol('FusionEquipPreview_' + recipeCapabilities.now());
    recipeCapabilities.fusion.selectedRecipe = equipmentMerge.id;
    const mergedBuffs = recipeCapabilities.rules.buffs.合并Buff列表.call(
      void 0,
      item1.自定义数据.get('fusedBuffs'),
      item2.自定义数据.get('fusedBuffs'),
    );
    if (mergedBuffs.length > 0) recipeCapabilities.fusion.result.自定义数据.set('fusedBuffs', mergedBuffs);
    else recipeCapabilities.fusion.result.自定义数据.delete('fusedBuffs');
    const mergedEnchantments = recipeCapabilities.rules.buffs.合并附魔列表.call(
      void 0,
      item1.自定义数据.get('附魔'),
      item2.自定义数据.get('附魔'),
    );
    recipeCapabilities.fusion.result.自定义数据.set('附魔', mergedEnchantments);
    const item1Dur = item1.自定义数据.get('耐久') || 0;
    const item1MaxDur = item1.自定义数据.get('原耐久') || item1Dur;
    const item2Dur = item2.自定义数据.get('耐久') || 0;
    const item2MaxDur = item2.自定义数据.get('原耐久') || item2Dur;
    const newMaxDur = item1MaxDur + Math.floor(item2MaxDur * 0.3);
    const newCurrDur = Math.min(newMaxDur, item1Dur + Math.floor(item2Dur * 0.7));
    recipeCapabilities.fusion.result.自定义数据.set('耐久', newCurrDur);
    recipeCapabilities.fusion.result.自定义数据.set('原耐久', newMaxDur);
    recipeCapabilities.fusion.result.强化 = item1.强化 || item2.强化;
    if (item1.自定义数据.get('不可破坏') || item2.自定义数据.get('不可破坏')) {
      recipeCapabilities.fusion.result.自定义数据.set('不可破坏', true);
    } else {
      recipeCapabilities.fusion.result.自定义数据.delete('不可破坏');
    }

    recipeCapabilities.fusion.result.品质 = Math.max(item1.品质, item2.品质);
    recipeCapabilities.fusion.result.颜色索引 = recipeCapabilities.fusion.result.品质 - 1;
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols } = transaction;
    const [item1, item2] = originalFusionSlotItems.filter(Boolean);

    if (
      !item1 ||
      !item2 ||
      !isEquipmentFusionItem(recipeCapabilities, item1) ||
      !isEquipmentFusionItem(recipeCapabilities, item2)
    ) {
      notifyRecipe(transaction, '融合错误：只有武器、装备或桶类道具才能进行此类融合！', '错误');
      return false;
    }

    const equipFusionEnergyCost = 20 + (item1.品质 + item2.品质) * 5;
    if (!payRecipeEnergy(transaction, equipFusionEnergyCost)) return false;

    const mergedItem = recipeCapabilities.rules.cloning.克隆物品.call(
      void 0,
      recipeCapabilities.fusion.result,
    );
    mergedItem.唯一标识 = Symbol('MergedEquip_' + recipeCapabilities.now());
    mergedItem.是否隐藏 = false;

    consumedItemSymbols.add(item1.唯一标识);
    consumedItemSymbols.add(item2.唯一标识);

    if (collectRecipeItem(transaction, mergedItem, true)) {
      notifyRecipe(transaction, `${mergedItem.获取名称()} 融合成功！`, '成功');
    } else {
      return rejectRecipeCollection(transaction);
    }

    return true;
  },
});

export const buffFusion = Object.freeze({
  id: '词条融合',
  preview(recipeCapabilities, { 武器槽实例, 材料实例列表, 金币总量 }) {
    const buffs = recipeCapabilities.rules.buffs.计算融合Buff.call(
      void 0,
      武器槽实例,
      材料实例列表,
      金币总量,
    );
    recipeCapabilities.fusion.result = recipeCapabilities.rules.cloning.克隆物品.call(void 0, 武器槽实例);
    recipeCapabilities.fusion.result.唯一标识 = Symbol('FusionBuffPreview_' + recipeCapabilities.now());
    recipeCapabilities.fusion.selectedRecipe = buffFusion.id;
    const 输入物品是否有不可破坏 = [武器槽实例, ...材料实例列表].some((item) =>
      item.自定义数据?.get('不可破坏'),
    );
    if (输入物品是否有不可破坏) {
      recipeCapabilities.fusion.result.自定义数据.set('不可破坏', true);
    }

    if (buffs.length > 0) {
      recipeCapabilities.fusion.result.自定义数据.set('fusedBuffs', buffs);
    } else {
      recipeCapabilities.fusion.result.自定义数据.delete('fusedBuffs');
    }
  },
  execute(recipeCapabilities, transaction) {
    const { originalFusionSlotItems, consumedItemSymbols, consumedGoldQuantities } = transaction;
    const 武器原件 = originalFusionSlotItems[0];
    if (!武器原件 || !recipeCapabilities.rules.buffs.是否为有效融合武器.call(void 0, 武器原件)) {
      notifyRecipe(transaction, '融合错误：原始武器无效！', '错误');
      return false;
    }

    const 待消耗材料实例 = [];
    let 总计消耗金币数量 = 0;

    for (let i = 1; i <= 3; i++) {
      const 物品 = originalFusionSlotItems[i];
      if (物品) {
        if (
          物品 instanceof recipeCapabilities.types.金币 &&
          recipeCapabilities.fusion.goldQuantities[i] > 0
        ) {
          总计消耗金币数量 += recipeCapabilities.fusion.goldQuantities[i];
        } else if (
          !(物品 instanceof recipeCapabilities.types.金币) &&
          recipeCapabilities.rules.buffs.是否为有效融合材料.call(void 0, 物品)
        ) {
          待消耗材料实例.push(物品);
        }
      }
    }

    const energyCostBuff = 10 + 待消耗材料实例.length * 3 + 总计消耗金币数量 * 0.5;
    if (!payRecipeEnergy(transaction, energyCostBuff)) return false;

    待消耗材料实例.forEach((材料) => consumedItemSymbols.add(材料.唯一标识));
    if (总计消耗金币数量 > 0) {
      originalFusionSlotItems.forEach((item, index) => {
        if (
          item instanceof recipeCapabilities.types.金币 &&
          recipeCapabilities.fusion.goldQuantities[index] > 0
        ) {
          consumedItemSymbols.add(item.唯一标识);
          consumedGoldQuantities[index] = recipeCapabilities.fusion.goldQuantities[index];
        }
      });
    }

    const 应用的Buffs = recipeCapabilities.fusion.result.自定义数据.get('fusedBuffs');
    if (应用的Buffs && 应用的Buffs.length > 0) {
      const 旧Buffs = 武器原件.自定义数据.get('fusedBuffs') || [];
      武器原件.自定义数据.set(
        'fusedBuffs',
        recipeCapabilities.rules.buffs.合并Buff列表.call(void 0, 旧Buffs, 应用的Buffs),
      );
      const materialChangeBuff = 应用的Buffs.find((b) => b.type === 'MATERIAL_CHANGE');
      if (materialChangeBuff) {
        武器原件.材质 = materialChangeBuff.value;
      }
      const rustIncreaseBuff = 应用的Buffs.find((b) => b.type === 'RUST_INCREASE');
      if (rustIncreaseBuff) {
        let rust = 武器原件.自定义数据.get('锈蚀度') || 0;
        武器原件.自定义数据.set('锈蚀度', rust + rustIncreaseBuff.value);
      }
      const 耐久倍率 = 应用的Buffs.find((b) => b.type === 'DURABILITY_MULTIPLIER');
      if (耐久倍率) {
        武器原件.自定义数据.set(
          '原耐久',
          Math.round(武器原件.自定义数据.get('原耐久') * (1 + 耐久倍率.value) * 10) / 10,
        );
        武器原件.自定义数据.set(
          '耐久',
          Math.round(武器原件.自定义数据.get('耐久') * (1 + 耐久倍率.value) * 10) / 10,
        );
      }
      const 耐久加成 = 应用的Buffs.find((b) => b.type === 'DURABILITY_BONUS');
      if (耐久加成) {
        武器原件.自定义数据.set('原耐久', 武器原件.自定义数据.get('原耐久') + 耐久加成.value);
        武器原件.自定义数据.set('耐久', 武器原件.自定义数据.get('耐久') + 耐久加成.value);
      }
      notifyRecipe(transaction, `${武器原件.获取名称()} 强化成功！`, '成功');
    } else {
      notifyRecipe(transaction, `${武器原件.获取名称()} 没有获得强化效果。`, '信息');
    }

    return true;
  },
});
