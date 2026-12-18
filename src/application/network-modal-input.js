import { hasNativePlayerAuthority, holdNetworkPlayerInputPause } from './network-player-lifecycle.js';

const owners = new WeakMap();

/** A visible native modal owns only a local input pause, never authoritative actor locks.
 * Each view releases its own lease; a later live view alone may claim keyboard focus. */
export function acquireNetworkModalInput(runtime) {
  if (!hasNativePlayerAuthority(runtime)) return null;
  let stack = owners.get(runtime);
  if (!stack) owners.set(runtime, (stack = []));
  const owner = { active: true, pause: null };
  stack.push(owner);
  const release = () => {
    if (!owner.active) return false;
    owner.active = false;
    const index = stack.indexOf(owner);
    if (index !== -1) stack.splice(index, 1);
    owner.pause?.release();
    if (!stack.length && owners.get(runtime) === stack) owners.delete(runtime);
    return true;
  };
  try {
    owner.pause = holdNetworkPlayerInputPause(runtime);
  } catch (error) {
    release();
    throw error;
  }
  // Input-retirement observers can synchronously open a newer view. Its pause/focus survive
  // this older opening's return, even when the actor and session identities did not change.
  if (!owner.pause || stack.at(-1) !== owner) {
    release();
    return null;
  }
  const current = () => owner.active && owner.pause.current();
  return Object.freeze({
    current,
    canFocus: () => current() && stack.findLast((entry) => entry.active && entry.pause?.current()) === owner,
    release,
  });
}
