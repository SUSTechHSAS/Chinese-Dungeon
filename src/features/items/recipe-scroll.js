function assertActor(actor, ports) {
  if (actor == null || typeof ports?.assertActor !== 'function')
    throw new TypeError('Recipe-scroll use requires an explicit actor');
  ports.assertActor(actor);
}

export function useRecipeScroll(actor, item, ports) {
  assertActor(actor, ports);

  if (item.自定义数据.get('静默回合') > 0) {
    ports.effects.notify(
      actor,
      `${item.获取名称()} 被浸湿了，暂时无法使用！(剩余 ${item.自定义数据.get('静默回合')} 回合)`,
      '警告',
    );
    return 0;
  }

  const recipe = item.自定义数据.get('recipe');
  if (recipe) {
    const recipeString = recipe.说明;
    if (!ports.game.getDiscoveredRecipes(actor).some((candidate) => candidate.说明 === recipeString)) {
      ports.game.getDiscoveredRecipes(actor).push(recipe);
      if (!ports.data.getFusionRecipes(actor).some((candidate) => candidate.说明 === recipeString)) {
        ports.data.getFusionRecipes(actor).push(recipe);
      }
      ports.effects.notify(actor, `学会了新配方: ${recipe.说明}`, '成功');
      ports.inventory.destroyItem(actor, item.唯一标识, true);
      return true;
    }

    ports.effects.notify(actor, '你已经知道这个配方了。', '信息');
    return true;
  }

  return false;
}
