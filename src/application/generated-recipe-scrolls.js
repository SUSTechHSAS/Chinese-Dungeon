import { generateRandomFusionRecipe } from '../features/crafting/generated-recipe-rules.js';
import { generateAndPlaceRandomRecipeScrolls } from '../features/world/generated-recipe-scrolls.js';

const portsByRuntime = new WeakMap();

function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  }
  return selectors;
}

function createPorts(runtime) {
  const ports = {
    world: liveSelectors(runtime, {
      itemPool: (current) => current.state.world.物品池,
      roomList: (current) => current.state.world.房间列表,
      lockedRooms: (current) => current.state.world.上锁房间列表,
    }),
    game: liveSelectors(runtime, {
      prng: (current) => current.state.game.prng,
      generatedRecipes: (current) => current.state.game.程序生成配方列表,
    }),
    data: liveSelectors(runtime, {
      hardcodedRecipes: (current) => current.data.融合配方列表,
    }),
    types: liveSelectors(runtime, {
      gold: (current) => current.types.金币,
      key: (current) => current.types.钥匙,
      recipeScroll: (current) => current.types.配方卷轴,
    }),
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
    recipes: {
      generateRandomFusionRecipe: (...args) =>
        Reflect.apply(runtime.rules.recipes.生成单个随机融合配方, undefined, args),
    },
    placement: liveSelectors(runtime, {
      placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
    }),
    get console() {
      return runtime.platform.console;
    },
  };
  return ports;
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function generateRandomFusionRecipeWithRuntime(runtime, 层数) {
  return generateRandomFusionRecipe(getPorts(runtime), 层数);
}

export function generateAndPlaceRandomRecipeScrollsWithRuntime(runtime, 层数) {
  return generateAndPlaceRandomRecipeScrolls(getPorts(runtime), 层数);
}
