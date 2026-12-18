import { getLocalActor } from './actor-directory.js';
import { playerBodies } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { worldTorchLight } from './world-actor-exploration.js';
import { getWorldExplorationRecord } from './world-actor-exploration-lifetime.js';
import { isPublicPlayerLight } from '../features/network/player-light.js';

function lightForActor(runtime, actor, local) {
  if (!actor || !(actor.attributes.当前生命值 > 0)) return null;
  let range = 0;
  if (actor !== local) range = worldTorchLight(runtime, actor);
  else {
    const Torch = Object.getOwnPropertyDescriptor(runtime.types, '火把')?.value;
    if (!Torch?.prototype) return null;
    for (const item of getActiveEquipment(actor)) {
      if (
        !item ||
        Object.getPrototypeOf(item) !== Torch.prototype ||
        actor.inventory.get(item.唯一标识) !== item ||
        (getItemOwner(item) && getItemOwner(item) !== actor) ||
        !(item.自定义数据.get('耐久') > 0) ||
        item.自定义数据.get('静默回合') > 0
      )
        continue;
      const value = item.自定义数据.get('光照范围');
      if (Number.isFinite(value) && value > range) range = value;
    }
  }
  const radius = Math.min(range, 2 * (runtime.state.world.地牢大小 - 1));
  return radius > 0 ? { radius, floor: runtime.state.world.当前层数 } : null;
}

export function publicWorldPlayerLight(runtime, actorId) {
  return lightForActor(
    runtime,
    playerBodies(runtime).find((body) => body.id === actorId),
    getLocalActor(runtime),
  );
}

export function sharedPlayerLightSources(runtime) {
  const local = getLocalActor(runtime),
    sources = [],
    hostIds = new Set();
  for (const actor of playerBodies(runtime)) {
    hostIds.add(actor.id);
    const light = lightForActor(runtime, actor, local);
    if (light) sources.push({ x: actor.position.x, y: actor.position.y, radius: light.radius });
  }
  if (runtime.session?.protocol?.enabled !== true) return sources;
  for (const player of runtime.state.network.其他玩家列表 ?? []) {
    if (
      hostIds.has(player.id) ||
      !isPublicPlayerLight(player.light) ||
      !player.light ||
      player.light.floor !== runtime.state.world.当前层数 ||
      !Number.isSafeInteger(player.x) ||
      !Number.isSafeInteger(player.y) ||
      player.x < 0 ||
      player.y < 0 ||
      player.x >= runtime.state.world.地牢大小 ||
      player.y >= runtime.state.world.地牢大小
    )
      continue;
    sources.push({ x: player.x, y: player.y, radius: player.light.radius });
  }
  return sources;
}

/** Carried native torches use their actual body; an unequipped/inactive torch cannot leave a ghost. */
export function unmanagedTimerLightSource(runtime, timer) {
  if (getWorldExplorationRecord(runtime, timer)) return null;
  const Torch = Object.getOwnPropertyDescriptor(runtime.types, '火把')?.value;
  if (timer && Torch?.prototype && Object.getPrototypeOf(timer) === Torch.prototype) {
    const local = getLocalActor(runtime);
    if (local.inventory.get(timer.唯一标识) === timer) return null;
  }
  return timer;
}
