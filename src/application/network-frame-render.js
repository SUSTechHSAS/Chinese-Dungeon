import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';

const pending = new WeakMap();

/** Network arrivals invalidate the view; the running display loop paints its latest state once.
 * Input still starts its animation in the input task, before any network round trip.
 */
export function queueNetworkFrameRender(runtime, draw) {
  if (
    runtime.headless ||
    runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) !== true ||
    runtime.state.network?.联机模式 !== true ||
    runtime.state.render?.动画帧运行过 !== true
  )
    return false;
  pending.set(runtime, draw);
  return true;
}

/** Called after every sprite and camera has advanced, including on otherwise idle frames. */
export function flushNetworkFrameRender(runtime) {
  const draw = pending.get(runtime);
  if (!draw) return false;
  pending.delete(runtime);
  if (!runtime.disposed) draw();
  return true;
}
