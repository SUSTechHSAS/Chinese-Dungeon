export function generateCaveRecipeScrolls(ports, caveArea, floor) {
  if (floor === null || floor < 0 || ports.game.isTutorialFloor) return;

  const scrollCount = 1 + Math.floor(ports.random() * floor);
  let placedCount = 0;

  for (let i = 0; i < scrollCount; i++) {
    const recipe = ports.effects.generateFusionRecipe().call(void 0, floor);
    if (recipe) {
      const scroll = new ports.types.配方卷轴({
        recipeData: recipe,
        层数: floor,
      });

      let placed = false;
      for (let attempt = 0; attempt < 50; attempt++) {
        const x = Math.floor(ports.random() * (100 + floor * 2));
        const y = Math.floor(ports.random() * (100 + floor * 2));
        if (ports.effects.positionAvailable().call(void 0, x, y, false)) {
          if (ports.effects.placeItem().call(void 0, scroll, x, y)) {
            placedCount++;
            placed = true;
            break;
          }
        }
      }
    }
  }

  if (placedCount > 0) {
    // Generation reports are intentionally silent.
  }
}
