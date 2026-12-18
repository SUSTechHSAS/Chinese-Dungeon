function invoke(callback, ...args) {
  return Reflect.apply(callback, undefined, args);
}

function drawRandom(ports) {
  return invoke(ports.random);
}

function createPreview(itemConfig) {
  return new itemConfig.类({});
}

/**
 * Generate one deterministic, non-duplicate fusion recipe.
 *
 * The item pool, constructors, generated-recipe collection and hard-coded
 * catalog are all capabilities so this rule does not read the runtime or a
 * global player directly.
 */
export function generateRandomFusionRecipe(ports, 层数) {
  const MAX_ATTEMPTS = 50;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const numInputs = Math.round(drawRandom(ports) * 0.7) + 2;
    const inputs = [];
    const inputItemNames = [];

    const 可用物品池 = Object.values(ports.world.itemPool)
      .flat()
      .filter(
        (itemCfg) =>
          itemCfg.最小层 <= 层数 &&
          createPreview(itemCfg).是否正常物品 &&
          itemCfg.类.name !== '配方卷轴' &&
          itemCfg.类.name !== '神秘商人' &&
          itemCfg.类.name !== '探险家' &&
          itemCfg.类.name !== '物品祭坛' &&
          itemCfg.类.name !== '耐久祭坛' &&
          itemCfg.类.name !== '背包扩容祭坛' &&
          itemCfg.类.name !== '重铸台' &&
          itemCfg.类.name !== '折跃门' &&
          itemCfg.类.name !== '寻宝戒指' &&
          itemCfg.类.name !== '罐子' &&
          itemCfg.类.name !== '洗身砚' &&
          itemCfg.类.name !== '神龛' &&
          itemCfg.类.name !== '挑战石碑',
      );

    if (
      可用物品池.length < numInputs &&
      !(numInputs === 2 && 可用物品池.length === 1 && drawRandom(ports) < 0.5)
    )
      continue;

    let canUseSpecial = true;
    for (let i = 0; i < numInputs; i++) {
      let selectedItemConfig;
      if (canUseSpecial && drawRandom(ports) < 0.3) {
        if (drawRandom(ports) < 0.7 && 层数 >= 0) {
          selectedItemConfig = {
            类: ports.types.gold,
            name: '金币',
            isSpecial: true,
            品质: 1,
          };
        } else if (层数 >= 1) {
          selectedItemConfig = {
            类: ports.types.key,
            name: '钥匙',
            isSpecial: true,
            品质: 1,
          };
        } else if (可用物品池.length > 0) {
          selectedItemConfig = 可用物品池[Math.floor(drawRandom(ports) * 可用物品池.length)];
        } else {
          continue;
        }
        if (selectedItemConfig.isSpecial) canUseSpecial = false;
      } else if (可用物品池.length > 0) {
        selectedItemConfig = 可用物品池[Math.floor(drawRandom(ports) * 可用物品池.length)];
      } else {
        break;
      }

      if (selectedItemConfig) {
        const tempInstance = new selectedItemConfig.类({});
        inputs.push(tempInstance.名称);
        inputItemNames.push(tempInstance.名称);
      }
    }

    if (inputs.length !== numInputs) continue;

    const outputPool = 可用物品池.filter(
      (itemCfg) =>
        !inputItemNames.includes(createPreview(itemCfg).名称) &&
        itemCfg.品质 >
          Math.min(
            ...inputs.map(
              (name) => (可用物品池.find((cfg) => createPreview(cfg).名称 === name) || { 品质: 1 }).品质,
            ),
          ),
    );

    if (outputPool.length === 0) continue;
    const outputItemConfig = outputPool[Math.floor(drawRandom(ports) * outputPool.length)];
    const outputInstance = new outputItemConfig.类({});

    const recipe = {
      输入: inputs.sort(),
      输出类: outputItemConfig.类.name,
      输出类名称: outputInstance.名称,
      输出数量: 1,
      输出配置: {
        品质: outputInstance.品质,
        强化: true,
      },
      说明: `${inputItemNames.join(' + ')} = ${outputInstance.名称}[强]`,
      发现层数: 层数,
    };

    const existingRecipe = ports.game.generatedRecipes.find(
      (r) =>
        r.输出类名称 === recipe.输出类名称 &&
        r.输入.length === recipe.输入.length &&
        r.输入.every((val, index) => val === recipe.输入[index]),
    );
    const existingHardcodedRecipe = ports.data.hardcodedRecipes.find(
      (r) =>
        (r.输出类名称 || r.输出类) === recipe.输出类名称 &&
        r.输入.length === recipe.输入.length &&
        r.输入.every((val, index) => val === recipe.输入[index]),
    );

    if (!existingRecipe && !existingHardcodedRecipe) {
      ports.game.generatedRecipes.push(recipe);
      return recipe;
    }
  }
  return null;
}
