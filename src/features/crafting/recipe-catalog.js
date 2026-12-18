import { getEnchantmentCatalog } from '../enchantments/catalog.js';
import {
  quenching,
  dilution,
  potionBucket,
  rusting,
  potionBomb,
  potionExtension,
} from './recipe-containers.js';
import {
  sharpening,
  enchanting,
  equipmentMerge,
  buffFusion,
  isEquipmentFusionItem,
} from './recipe-equipment.js';
import { glassToIron, woodConversion } from './recipe-materials.js';
import { namedRecipe } from './recipe-named.js';

// Matching returns the very descriptor that owns preview and execution. These
// two orders are intentionally different: both preserve v1535's live reads.
const executionOrder = Object.freeze([
  potionBucket,
  potionBomb,
  enchanting,
  potionExtension,
  glassToIron,
  woodConversion,
  quenching,
  rusting,
  dilution,
  namedRecipe,
  sharpening,
  equipmentMerge,
  buffFusion,
]);

function findBuiltInExecutionRecipe(recipeCapabilities) {
  for (const recipe of executionOrder) {
    if (
      recipe.acceptsSelection
        ? recipe.acceptsSelection(recipeCapabilities)
        : recipeCapabilities.fusion.selectedRecipe === recipe.id
    )
      return recipe;
  }
}

function match(recipe, inputs) {
  return { recipe, inputs };
}

function matchSharpening(recipeCapabilities, { items }) {
  const 磨刀石实例 = items.find((item) => item instanceof recipeCapabilities.types.磨刀石);
  const 武器实例ForSharpen = items.find((item) => item instanceof recipeCapabilities.types.武器类);
  const firstIsStone = recipeCapabilities.fusion.items[0] instanceof recipeCapabilities.types.磨刀石;
  if (items.length === 2 && 磨刀石实例 && 武器实例ForSharpen && firstIsStone) {
    if (磨刀石实例.自定义数据.get('耐久') > 0) return match(sharpening, { 武器实例ForSharpen });
  }
}

function matchContainers(recipeCapabilities, { items, supportedPotions }) {
  if (items.length !== 2) return;
  const 岩浆桶实例 = items.find((item) => item instanceof recipeCapabilities.types.岩浆桶);
  const 武器实例 = items.find((item) => item instanceof recipeCapabilities.types.武器类);
  if (岩浆桶实例 && 武器实例) return match(quenching, { 武器实例 });
  const 水桶实例 = items.find((item) => item instanceof recipeCapabilities.types.水桶);
  const 药水实例 = items.find((item) => item instanceof recipeCapabilities.types.药水类);
  if (水桶实例 && 药水实例) return match(dilution, { 药水实例 });
  const 血水桶实例 = items.find((item) => item instanceof recipeCapabilities.types.血水桶);
  if (血水桶实例 && 药水实例 && supportedPotions.some((Type) => 药水实例 instanceof Type)) {
    return match(potionBucket, { 血水桶实例, 药水实例 });
  }
  const 铁武器实例 = items.find(
    (item) =>
      item instanceof recipeCapabilities.types.武器类 && item.材质 === recipeCapabilities.data.materials.铁质,
  );
  if (水桶实例 && 铁武器实例) return match(rusting, { 铁武器实例 });
}

function matchBombOrGlass(recipeCapabilities, { items, supportedPotions }) {
  if (items.length !== 2) return;
  const 炸弹实例 = items.find(
    (item) =>
      item instanceof recipeCapabilities.types.炸弹 && !(item instanceof recipeCapabilities.types.药水弹),
  );
  const 药水实例 = items.find((item) => item instanceof recipeCapabilities.types.药水类);
  if (炸弹实例 && 药水实例 && supportedPotions.some((Type) => 药水实例 instanceof Type)) {
    return match(potionBomb, { 炸弹实例, 药水实例 });
  }
  const item1 = items[0];
  const item2 = items[1];
  let glassItem = null;
  let rustedIronItem = null;
  if (
    item1.材质 === recipeCapabilities.data.materials.玻璃 &&
    item2.材质 === recipeCapabilities.data.materials.铁质 &&
    item2.自定义数据.get('锈蚀度') > 0
  ) {
    glassItem = item1;
    rustedIronItem = item2;
  } else if (
    item2.材质 === recipeCapabilities.data.materials.玻璃 &&
    item1.材质 === recipeCapabilities.data.materials.铁质 &&
    item1.自定义数据.get('锈蚀度') > 0
  ) {
    glassItem = item2;
    rustedIronItem = item1;
  }
  if (glassItem && rustedIronItem) return match(glassToIron, { glassItem });
}

function matchEnchantment(recipeCapabilities, { items }) {
  const 附魔卷轴实例 = items.find(
    (item) => item instanceof recipeCapabilities.types.附魔卷轴 && item.自定义数据.get('已解锁'),
  );
  const otherItems = items.filter((item) => !(item instanceof recipeCapabilities.types.附魔卷轴));
  if (附魔卷轴实例 && otherItems.length === 1) {
    const 目标物品实例 = otherItems[0];
    if (
      目标物品实例 instanceof recipeCapabilities.types.武器类 ||
      目标物品实例 instanceof recipeCapabilities.types.防御装备类
    ) {
      const 附魔种类 = 附魔卷轴实例.当前附魔效果名;
      const allowed = getEnchantmentCatalog(附魔卷轴实例).get(附魔种类)?.allowedTypes;
      let compatible = allowed && allowed.includes(目标物品实例.类型);
      if (
        compatible &&
        目标物品实例.自定义数据
          .get('附魔')
          ?.some((effect) => effect.种类 === 附魔种类 && effect.等级 >= 附魔卷轴实例.品质)
      )
        compatible = false;
      if (compatible) return match(enchanting, { 附魔卷轴实例, 目标物品实例, 附魔种类 });
    }
  }
}

function matchPotionExtension(recipeCapabilities, { entries }) {
  const firstSlotItem = recipeCapabilities.fusion.items[0];
  if (firstSlotItem && firstSlotItem instanceof recipeCapabilities.types.药水类) {
    let onlyPotionAndGold = true;
    let totalGold = 0;
    if (entries.length > 1) {
      for (let i = 1; i < 4; i++) {
        const item = recipeCapabilities.fusion.items[i];
        if (item) {
          if (
            item instanceof recipeCapabilities.types.金币 &&
            recipeCapabilities.fusion.goldQuantities[i] > 0
          )
            totalGold += recipeCapabilities.fusion.goldQuantities[i];
          else {
            onlyPotionAndGold = false;
            break;
          }
        }
      }
    } else onlyPotionAndGold = false;
    if (onlyPotionAndGold && totalGold > 0) return match(potionExtension, { firstSlotItem, totalGold });
  }
}

function matchNamedRecipe(recipeCapabilities, { items, sortedNames }) {
  const combinedRecipes = [
    ...recipeCapabilities.fusion.generatedRecipes,
    ...recipeCapabilities.data.fusionRecipes,
  ];
  for (const 配方 of combinedRecipes) {
    const sortedInputs = [...配方.输入].sort();
    if (
      sortedNames.length === sortedInputs.length &&
      sortedNames.every((name, index) => name === sortedInputs[index])
    ) {
      const 输出类构造器 = recipeCapabilities.registry.constructors[配方.输出类];
      if (输出类构造器) return match(namedRecipe, { 配方, 输出类构造器, 融合槽物品实例列表: items });
    }
  }
}

function matchEquipment(recipeCapabilities, { entries }) {
  if (entries.length === 2) {
    const item1 = entries[0].item;
    const item2 = entries[1].item;
    if (
      item1 &&
      item2 &&
      item1.名称 === item2.名称 &&
      isEquipmentFusionItem(recipeCapabilities, item1) &&
      isEquipmentFusionItem(recipeCapabilities, item2) &&
      item1.constructor.name === item2.constructor.name
    ) {
      return match(equipmentMerge, { item1, item2 });
    }
  }
}

function matchBuffs(recipeCapabilities) {
  const 武器槽实例 = recipeCapabilities.fusion.items[0];
  if (武器槽实例 && recipeCapabilities.rules.buffs.是否为有效融合武器.call(void 0, 武器槽实例)) {
    const 材料实例列表 = [];
    let 金币总量 = 0;
    for (let i = 1; i < 4; i++) {
      const item = recipeCapabilities.fusion.items[i];
      if (item) {
        if (item instanceof recipeCapabilities.types.金币)
          金币总量 += recipeCapabilities.fusion.goldQuantities[i];
        else if (recipeCapabilities.rules.buffs.是否为有效融合材料.call(void 0, item))
          材料实例列表.push(item);
      }
    }
    if (材料实例列表.length > 0 || 金币总量 > 0)
      return match(buffFusion, { 武器槽实例, 材料实例列表, 金币总量 });
  }
}

function matchWood(recipeCapabilities) {
  if (
    recipeCapabilities.fusion.items[0] &&
    recipeCapabilities.fusion.items[1] &&
    recipeCapabilities.fusion.items[0].材质 === recipeCapabilities.data.materials.木质 &&
    recipeCapabilities.fusion.items[1] instanceof recipeCapabilities.types.药水类
  ) {
    return match(woodConversion, {});
  }
}

const remainingMatchers = Object.freeze([
  matchContainers,
  matchBombOrGlass,
  matchEnchantment,
  matchPotionExtension,
  matchNamedRecipe,
  matchEquipment,
  matchBuffs,
  matchWood,
]);

function findBuiltInPreviewRecipe(recipeCapabilities, context) {
  const sharpen = matchSharpening(recipeCapabilities, context);
  if (sharpen) return sharpen;
  // Read this old allow-list only after sharpening fails, including non-pair slots.
  context.supportedPotions = [
    recipeCapabilities.types.治疗药水,
    recipeCapabilities.types.狂暴药水,
    recipeCapabilities.types.隐身药水,
    recipeCapabilities.types.硫酸药水,
    recipeCapabilities.types.中毒药水,
    recipeCapabilities.types.冰冻药水,
    recipeCapabilities.types.抗火药水,
    recipeCapabilities.types.失明药水,
  ];
  for (const select of remainingMatchers) {
    const selected = select(recipeCapabilities, context);
    if (selected) return selected;
  }
}

/**
 * Extensions are local to a catalogue and run after built-ins. A descriptor's
 * match returns an input object (or a falsy value); preview owns the result and
 * presentation, execute returns true to commit consumed slots or false to stop.
 * Existing grouped matching stays intact to preserve shared/live type lookups.
 */
export function createRecipeCatalog(additionalRecipes = []) {
  const ids = new Set(executionOrder.flatMap((recipe) => [recipe.id, ...(recipe.aliases ?? [])]));
  const extensions = additionalRecipes.map((recipe) => {
    if (typeof recipe.id !== 'string' || !recipe.id || ids.has(recipe.id)) {
      throw new TypeError(`Invalid or duplicate fusion recipe: ${recipe.id}`);
    }
    for (const method of ['match', 'preview', 'execute']) {
      if (typeof recipe[method] !== 'function') throw new TypeError(`Recipe ${recipe.id} requires ${method}`);
    }
    ids.add(recipe.id);
    const definition = Object.freeze({ ...recipe });
    return Object.freeze({
      ...definition,
      preview(recipeCapabilities, inputs) {
        recipeCapabilities.fusion.selectedRecipe = definition.id;
        return definition.preview(recipeCapabilities, inputs);
      },
    });
  });
  return Object.freeze({
    findExecutionRecipe(recipeCapabilities) {
      recipeCapabilities.assertActor(recipeCapabilities.actor);
      return (
        findBuiltInExecutionRecipe(recipeCapabilities) ??
        extensions.find((recipe) => recipeCapabilities.fusion.selectedRecipe === recipe.id)
      );
    },
    findPreviewRecipe(recipeCapabilities, context) {
      recipeCapabilities.assertActor(recipeCapabilities.actor);
      const builtIn = findBuiltInPreviewRecipe(recipeCapabilities, context);
      if (builtIn) return builtIn;
      for (const recipe of extensions) {
        const inputs = recipe.match(recipeCapabilities, context);
        if (inputs) return match(recipe, inputs);
      }
    },
  });
}

export const recipeCatalog = createRecipeCatalog();
export const findExecutionRecipe = recipeCatalog.findExecutionRecipe;
export const findPreviewRecipe = recipeCatalog.findPreviewRecipe;
