/**
 * Deterministic in-place shuffle (Fisher–Yates) drawing from `random`. v1535 shuffled with
 * `array.sort(() => random() - 0.5)`. An inconsistent comparator makes Array.prototype.sort
 * implementation-defined: in V8 the same input and the same random stream gave different orders
 * and a different number of random draws depending on whether sort was still interpreted or
 * already optimised. Seeded floors, monster summons and loot therefore changed with timing and
 * machine load (bugfix audit seeded-shuffle). This draws exactly array.length - 1 values.
 */
export function shuffleInPlace(array, random) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1))); // a source returning 1 stays in range
    const value = array[i];
    array[i] = array[j];
    array[j] = value;
  }
  return array;
}
