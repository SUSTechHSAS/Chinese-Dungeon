export function formatRecipeScrollTooltip(item, getBaseTooltip) {
  const recipe = item.自定义数据.get('recipe');
  let description = getBaseTooltip();
  if (recipe && recipe.说明) description += `\n配方内容: ${recipe.说明}`;
  return description;
}
