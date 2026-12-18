import { triggerMonsterHitAnimation } from '../ui/monster-hit-animation.js';

const localPorts = new WeakMap();

function getLocalMonsterHitAnimationPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      getDraw: () => runtime.rules.renderer.绘制,
      getSetTimeout: () => runtime.platform.setTimeout,
      isCurrent: (monster) => !runtime.disposed && runtime.state.world.所有怪物.includes(monster),
    });
  }
  return localPorts.get(runtime);
}

export function triggerLocalMonsterHitAnimation(runtime, monster) {
  if (runtime.headless === true) return;
  triggerMonsterHitAnimation(getLocalMonsterHitAnimationPorts(runtime), monster);
}
