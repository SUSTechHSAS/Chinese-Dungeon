import { cloneHostData, hostWireBytes } from '../network/host-state-data.js';

/** Shared, inert knowledge only. No constructor, callback or fusion execution crosses the wire. */
export const RECIPE_KNOWLEDGE_CAPABILITY = 'recipe-knowledge-v1';
export const RECIPE_KNOWLEDGE_VERSION = 1;
export const RECIPE_KNOWLEDGE_LIMITS = Object.freeze({
  maxRecipes: 4096,
  maxInputs: 32,
  maxRecipeBytes: 64 * 1024,
  maxBytes: 4 * 1024 * 1024,
});
const fields = new Set(['输入', '输出类', '输出类名称', '输出数量', '输出配置', '说明', '发现层数']);
const text = (value, maximum, empty = false) =>
  typeof value === 'string' && (empty || value.length > 0) && value.length <= maximum;
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const invalid = () => {
  throw new TypeError('Invalid shared recipe knowledge');
};

export function readRecipeData(value) {
  const recipe = cloneHostData(value, {
    maxNodes: 8192,
    maxDepth: 16,
    maxBytes: RECIPE_KNOWLEDGE_LIMITS.maxRecipeBytes,
  });
  if (
    !object(recipe) ||
    Object.keys(recipe).some((key) => !fields.has(key)) ||
    !Array.isArray(recipe.输入) ||
    recipe.输入.length < 1 ||
    recipe.输入.length > RECIPE_KNOWLEDGE_LIMITS.maxInputs ||
    !recipe.输入.every((name) => text(name, 256)) ||
    !text(recipe.输出类, 256) ||
    (recipe.输出类名称 !== undefined && !text(recipe.输出类名称, 256, true)) ||
    (recipe.输出数量 !== undefined && (!Number.isSafeInteger(recipe.输出数量) || recipe.输出数量 < 1)) ||
    (recipe.输出配置 !== undefined && !object(recipe.输出配置)) ||
    (recipe.说明 !== undefined && !text(recipe.说明, 2048, true)) ||
    (recipe.发现层数 !== undefined && !Number.isSafeInteger(recipe.发现层数)) ||
    hostWireBytes(recipe) > RECIPE_KNOWLEDGE_LIMITS.maxRecipeBytes
  )
    invalid();
  // Unknown string output IDs are still readable knowledge, just as the original default scroll.
  // Host recipe matching, not this DTO, decides whether an output can actually be constructed.
  return recipe;
}

export function readRecipeList(value, { uniqueDescriptions = false } = {}) {
  const input = cloneHostData(value, {
    maxNodes: 200000,
    maxDepth: 20,
    maxBytes: RECIPE_KNOWLEDGE_LIMITS.maxBytes,
  });
  if (!Array.isArray(input) || input.length > RECIPE_KNOWLEDGE_LIMITS.maxRecipes) invalid();
  const recipes = input.map(readRecipeData);
  if (uniqueDescriptions && new Set(recipes.map((recipe) => recipe.说明)).size !== recipes.length) invalid();
  if (hostWireBytes(recipes) > RECIPE_KNOWLEDGE_LIMITS.maxBytes) invalid();
  return Object.freeze(recipes);
}

export function readRecipeKnowledge(value) {
  const data = cloneHostData(value, {
    maxNodes: 200000,
    maxDepth: 20,
    maxBytes: RECIPE_KNOWLEDGE_LIMITS.maxBytes,
  });
  if (
    !object(data) ||
    data.version !== RECIPE_KNOWLEDGE_VERSION ||
    Object.keys(data).length !== 2 ||
    !Object.hasOwn(data, 'version') ||
    !Object.hasOwn(data, 'recipes')
  )
    invalid();
  const recipes = readRecipeList(data.recipes, { uniqueDescriptions: true });
  return Object.freeze({ version: RECIPE_KNOWLEDGE_VERSION, recipes });
}

export function isRecipeKnowledge(value) {
  try {
    readRecipeKnowledge(value);
    return true;
  } catch {
    return false;
  }
}
