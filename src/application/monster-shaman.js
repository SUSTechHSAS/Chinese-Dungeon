import { getLocalActor } from './actor-directory.js';
import { shouldTickWorldSurvivalSource } from './world-survival-stone.js';
import { hasOtherPlayers } from './actor-rules.js';
import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { isMonsterActorTargetable } from './monster-target-lifecycle.js';
import { isWorldActorPetPresent } from './world-actor-presence.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for shaman healing and target selection. */
export function getLocalMonsterShamanPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const assertActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Shaman actor does not match runtime');
    };
    const world = {};
    for (const [name, key] of [
      ['monsters', '所有怪物'],
      ['monsterStatuses', '怪物状态表'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    const types = {};
    for (const [name, key] of [
      ['monster', '怪物'],
      ['pet', '宠物'],
    ])
      Object.defineProperty(types, name, { get: () => runtime.types[key] });
    const effects = {
      getPath: (selectedActor) => {
        assertActor(selectedActor);
        return (monster) => monster.计算路径;
      },
      getTargetPath: (selectedActor) => {
        assertActor(selectedActor);
        return (monster) => monster.计算目标路径;
      },
      getHealthBar: (selectedActor) => {
        assertActor(selectedActor);
        return (target) =>
          target instanceof runtime.types.宠物 ? target.更新宠物管理窗口() : target.绘制血条();
      },
      getLog: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.notifications.添加日志;
      },
    };
    localPorts.set(runtime, {
      actor,
      world,
      types,
      effects,
      getHealingPets: () =>
        (runtime.players?.list() ?? [actor])
          .filter((owner) => isMonsterActorTargetable(runtime, owner))
          .flatMap((owner) => owner.activePets.filter((pet) => isWorldActorPetPresent(runtime, owner, pet))),
      target: {
        body(selectedActor, monster) {
          assertActor(selectedActor);
          if (!hasOtherPlayers(runtime)) return isMonsterActorTargetable(runtime, actor) ? actor : null;
          return resolveMonsterSkillTarget(getLocalMonsterTargetingScope(runtime), monster)?.actor ?? null;
        },
      },
      shouldTickEntity: (entity) => shouldTickWorldSurvivalSource(runtime, entity),
    });
  }
  return localPorts.get(runtime);
}
