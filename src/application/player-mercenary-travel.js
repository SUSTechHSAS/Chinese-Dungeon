import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for floor travel; it is not a remote world authority. */
export function getLocalMercenaryTravelPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      get world() {
        return runtime.state.world;
      },
      get types() {
        return runtime.types;
      },
      get data() {
        return runtime.data;
      },
      effects: {
        getNotify: () => runtime.rules.notifications.显示通知,
        getSchedule: () => runtime.platform.setTimeout,
        getFindPlacement: () => runtime.rules.generation.寻找可放置位置,
        getUpdateIndicators: () => runtime.rules.indicators.更新物体指示器,
        getPositionAvailable: () => runtime.rules.placement.位置是否可用,
      },
    });
  return localPorts.get(runtime);
}
