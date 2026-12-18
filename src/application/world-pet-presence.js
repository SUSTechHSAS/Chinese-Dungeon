import { getLocalActor } from './actor-directory.js';
import { playerBodies } from './actor-rules.js';
import { shouldTickWorldSurvivalSource } from './world-survival-stone.js';
import { getWorldActorPet, isSupportedWorldActorPet, supportedWorldActorPets } from './world-actor-pets.js';
import {
  isPublicPetList,
  publicPetNamePreview,
  publicPetVisualPosition,
} from '../features/network/pet-presence.js';

const sprites = new WeakMap();

function nativeEntries(runtime) {
  const result = [],
    local = getLocalActor(runtime);
  for (const actor of playerBodies(runtime)) {
    if (actor === local) continue;
    for (const pet of actor.activePets) {
      const record = getWorldActorPet(runtime, pet);
      if (
        record?.actor === actor &&
        shouldTickWorldSurvivalSource(runtime, pet) !== false &&
        record.current() &&
        pet.是否已放置 &&
        pet.层数 === runtime.state.world.当前层数
      )
        result.push({ pet, actor, status: actor.petStatuses.get(pet) });
    }
  }
  return result;
}

/** Safe host projection for players[].pets. A rules host must still route this to the right floor. */
export function listPublicWorldPets(runtime, actorId) {
  const actor = playerBodies(runtime).find((body) => body.id === actorId);
  if (!actor) return [];
  return actor.activePets
    .filter((pet) => {
      if (
        shouldTickWorldSurvivalSource(runtime, pet) === false ||
        !isSupportedWorldActorPet(runtime, pet) ||
        !pet.是否已放置 ||
        pet.层数 !== runtime.state.world.当前层数 ||
        actor.inventory.get(pet.唯一标识) === pet
      )
        return false;
      const record = getWorldActorPet(runtime, pet);
      return actor === getLocalActor(runtime) || (record?.actor === actor && record.current());
    })
    .map((pet) => {
      const status = actor.petStatuses.get(pet);
      return {
        id: String(pet.唯一标识),
        name: publicPetNamePreview(pet.名称),
        kind: supportedWorldActorPets.find(
          (name) => Object.getPrototypeOf(pet) === runtime.types[name]?.prototype,
        ),
        x: pet.x,
        y: pet.y,
        floor: pet.层数,
        health: pet.自定义数据.get('当前生命值'),
        maximumHealth: pet.自定义数据.get('最大生命值'),
        color: pet.颜色表[pet.颜色索引] || '#ffffff',
        status: status
          ? { type: status.类型, icon: status.图标 || '?', color: status.颜色 || '#ffffff' }
          : null,
      };
    });
}

function sprite(runtime, data) {
  let pet = sprites.get(data);
  if (!pet) {
    pet = {
      x: data.x,
      y: data.y,
      层数: data.floor,
      是否已放置: true,
      颜色表: [data.color],
      颜色索引: 0,
      显示图标: runtime.state.render.图标映射[data.kind] ?? '🐾',
      自定义数据: new Map([
        ['当前生命值', data.health],
        ['最大生命值', data.maximumHealth],
      ]),
    };
    sprites.set(data, pet);
  }
  return pet;
}

/** Observer visibility is applied by the renderer, not replaced by the pet owner's exploration. */
export function getRemoteDungeonPets(runtime) {
  const entries = nativeEntries(runtime),
    hostIds = new Set(entries.map((entry) => entry.actor.id));
  if (runtime.session?.protocol?.enabled !== true) return entries;
  for (const player of runtime.state.network.其他玩家列表 ?? []) {
    if (hostIds.has(player.id) || !isPublicPetList(player.pets)) continue;
    for (const data of player.pets) {
      if (
        data.floor !== runtime.state.world.当前层数 ||
        data.x >= runtime.state.world.地牢大小 ||
        data.y >= runtime.state.world.地牢大小
      )
        continue;
      entries.push({
        pet: sprite(runtime, data),
        status: data.status
          ? {
              类型: data.status.type,
              图标: data.status.icon,
              颜色: data.status.color,
            }
          : null,
        position: () => {
          const point = publicPetVisualPosition(data, runtime.platform.now());
          return [point.x, point.y];
        },
      });
    }
  }
  return entries;
}
