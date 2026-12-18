import { initializeSeededRandom } from '../features/game/seeded-random-rule.js';

export const id = 'application/seeded-random';

export function initializeRandomForRuntime(runtime, seed) {
  return initializeSeededRandom(
    () => runtime.state.game,
    seed,
    (value) => runtime.rules.buffs.哈希字符串.call(void 0, value),
    runtime,
  );
}
