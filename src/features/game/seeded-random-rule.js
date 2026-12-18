/** Runtime-free seeded random state transition. */

// A runtime publishes staged checkpoint fields into its original game object.
// Retain its generator across that handoff, but resolve each draw on the live
// state. Standalone construction (e.g. prize previews) remains isolated per game.
const generators = new WeakMap();

export function initializeSeededRandom(getGameState, seed, hashString, owner = null) {
  const game = getGameState();
  game.随机数状态 = hashString(seed.toString());
  const key = owner ?? game;
  let generator = generators.get(key);
  if (!generator) {
    generator = () => {
      const current = getGameState();
      current.随机数状态 = (current.随机数状态 * 9301 + 49297) % 233280;
      return current.随机数状态 / 233280;
    };
    generators.set(key, generator);
  }
  game.prng = generator;
}
