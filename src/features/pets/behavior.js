/** Distinct search/follow budgets; changing one does not silently change the other algorithms. */
export const petBehaviorDefaults = Object.freeze({
  collectionRadius: 15,
  foodRadius: 20,
  returnDistance: 15,
  followDistance: 3,
  targetSight: 15,
  maximumPathLength: 15,
  pathBudget: 999,
  lowHealthRatio: 0.4,
});

/** Explicit behavior configuration for extensions; built-in pets retain the v1535 values. */
export function createPetBehavior(overrides = {}) {
  return Object.freeze({ ...petBehaviorDefaults, ...overrides });
}
