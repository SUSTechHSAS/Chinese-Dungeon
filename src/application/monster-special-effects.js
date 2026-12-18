import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { createLocalStatusEffectType } from './player-status-effect.js';
import { checkVictimProtection } from './protection.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, protectionFor, statusTypeFor } from './actor-rules.js';
import { isWorldActorPresent, isPlayerOwnedPetPresent } from './world-actor-presence.js';
import { getWorldActorLog } from './world-actor-feedback.js';
import {
  captureMonsterActorPresence,
  captureMonsterActorTarget,
  isMonsterActorTargetable,
} from './monster-target-lifecycle.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for the distinct monster reaction rules. */
export function getLocalMonsterSpecialEffectsPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const targeting = getLocalMonsterTargetingScope(runtime);
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['dungeonSize', '地牢大小'],
      ['monsterStatuses', '怪物状态表'],
      ['monsters', '所有怪物'],
    ])
      Object.defineProperty(world, name, {
        get: () => runtime.state.world[key],
        set: (value) => {
          runtime.state.world[key] = value;
        },
      });

    const data = {};
    for (const [name, key] of [
      ['cellTypes', '单元格类型'],
      ['poisonColor', '效果颜色编号映射'],
    ])
      Object.defineProperty(data, name, {
        get: () =>
          name === 'poisonColor'
            ? runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.中毒]
            : runtime.data[key],
      });
    Object.defineProperty(data, 'freezeIcon', { get: () => runtime.state.render.图标映射.冰冻怪物 });

    const types = {};
    for (const [name, key] of [
      ['monster', '怪物'],
      ['pet', '宠物'],
      ['fireItem', '火焰物品'],
    ])
      Object.defineProperty(types, name, { get: () => runtime.types[key] });

    // The skill target may be another player's body (application/world-actors.js): its damage,
    // statuses, equipment and suit are its own.
    const effects = {
      getDamageActor: (selectedActor) => {
        if (isWorldActor(runtime, selectedActor))
          return (amount, source) =>
            runtime.rules.combat.伤害玩家.call(void 0, amount, source, selectedActor);
        if (selectedActor !== actor) throw new TypeError('Monster special effect actor is not local');
        return runtime.rules.combat.伤害玩家;
      },
      getStatusType: (selectedActor) => {
        if (isWorldActor(runtime, selectedActor)) return statusTypeFor(runtime, selectedActor);
        if (selectedActor !== actor) throw new TypeError('Monster status owner is not local');
        return createLocalStatusEffectType(runtime);
      },
      getLog: (selectedActor) =>
        isWorldActor(runtime, selectedActor)
          ? getWorldActorLog(runtime, selectedActor)
          : runtime.rules.notifications.添加日志,
      getCellEffect: () => runtime.rules.effects.计划显示格子特效,
      getActiveEquipment: (selectedActor) => {
        if (selectedActor !== actor && !isWorldActor(runtime, selectedActor))
          throw new TypeError('Monster equipment owner is not local');
        return getActiveEquipment(selectedActor);
      },
      getDamagePet: (selectedActor, pet) => {
        if (selectedActor !== actor && !isWorldActor(runtime, selectedActor))
          throw new TypeError('Monster pet owner does not match actor');
        return pet.受伤;
      },
      getProtection: (selectedActor, entity) =>
        isWorldActor(runtime, selectedActor)
          ? protectionFor(runtime, selectedActor)(entity)
          : checkVictimProtection(runtime, entity, selectedActor),
      getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
      getHealthBar: (_selectedActor, monster) => monster.绘制血条,
    };

    localPorts.set(runtime, {
      actor,
      world,
      data,
      types,
      effects,
      targeting: {
        resolveBodySource: (selectedActor, source) => {
          if (selectedActor !== actor) throw new TypeError('Monster targeting actor is not local');
          if (source === '玩家') return isMonsterActorTargetable(runtime, actor) ? actor : null;
          if (!source || typeof source !== 'object') return null;
          return (
            targeting.actors.find(
              (owner) => isMonsterActorTargetable(runtime, owner) && owner.position === source,
            ) ?? null
          );
        },
        captureActor: (owner) => captureMonsterActorTarget(runtime, owner),
        capturePet: (owner, pet) => {
          const current = captureMonsterActorPresence(runtime, owner);
          return () =>
            current() &&
            isPlayerOwnedPetPresent(runtime, owner, pet) &&
            pet.自定义数据.get('当前生命值') > 0 &&
            !pet.自定义数据.get('休眠中');
        },
        resolveBody: (selectedActor, monster) => {
          if (selectedActor !== actor) throw new TypeError('Monster targeting actor is not local');
          const target = monster.目标;
          return target
            ? (targeting.actors.find(
                (owner) =>
                  isMonsterActorTargetable(runtime, owner) &&
                  owner.position.x === target.x &&
                  owner.position.y === target.y,
              ) ?? null)
            : null;
        },
        resolve: (selectedActor, monster) => {
          if (selectedActor !== actor) throw new TypeError('Monster targeting actor is not local');
          return resolveMonsterSkillTarget(targeting, monster);
        },
        listAreaTargets: () =>
          targeting.actors
            .filter(
              (owner) =>
                isWorldActorPresent(runtime, owner) &&
                !(runtime.players?.localIsObserver === true && runtime.players.local === owner),
            )
            .map((owner) => ({
              actor: owner,
              position: owner.position,
              pets: owner.activePets,
              current: captureMonsterActorPresence(runtime, owner),
            })),
        isBodyCurrent: (owner) => isMonsterActorTargetable(runtime, owner),
        isPetCurrent: (owner, pet) =>
          isPlayerOwnedPetPresent(runtime, owner, pet) &&
          pet.自定义数据.get('当前生命值') > 0 &&
          !pet.自定义数据.get('休眠中'),
      },
    });
  }
  return localPorts.get(runtime);
}
