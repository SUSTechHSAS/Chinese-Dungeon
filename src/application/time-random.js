import { runtimeDateNow } from './runtime-clock.js';
import { generateTimeRandomNumber } from '../features/game/time-random-rule.js';

export const id = 'application/time-random';

export function generateTimeRandomNumberForRuntime(runtime, length = 16) {
  return generateTimeRandomNumber(
    () => runtimeDateNow(runtime),
    () => runtime.state.game.prng,
    length,
  );
}
