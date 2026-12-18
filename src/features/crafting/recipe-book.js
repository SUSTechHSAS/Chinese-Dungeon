/** Return the latest known recipe for each displayed description. */
export function collectKnownRecipes(recipes, generatedRecipes) {
  const known = new Map();

  recipes.forEach((recipe) => {
    if (recipe.说明) {
      known.set(recipe.说明, recipe);
    } else {
      const inputNames = recipe.输入.join(' + ');
      const outputName = recipe.输出类名称 || recipe.输出类;
      const temporaryDescription = `${inputNames} = ${outputName}`;
      known.set(temporaryDescription, { ...recipe, 说明: temporaryDescription });
    }
  });

  generatedRecipes.forEach((recipe) => {
    if (recipe.说明) known.set(recipe.说明, recipe);
  });

  return known;
}
