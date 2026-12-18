import { getLocalActor } from './actor-directory.js';
import { hasOtherPlayers } from './actor-rules.js';
import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { isMonsterActorTargetable } from './monster-target-lifecycle.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for the spider's movement webs and ranged spit. */
export function getLocalMonsterSpiderPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const assertActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Spider actor does not match runtime');
    };
    const effects = {
      getRandom: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.state.game.prng;
      },
      getPlaceItem: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.placement.放置物品到单元格;
      },
      getLineOfSight: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.pathfinding.检查视线;
      },
      getLog: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.notifications.添加日志;
      },
      getCellEffects: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.effects.计划显示格子特效;
      },
      getStraightPath: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.pathfinding.获取直线路径;
      },
    };
    const types = {
      getWeb: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.types.蛛网;
      },
    };
    // The spit's target may be another player's body (application/world-actors.js).
    const targeting = getLocalMonsterTargetingScope(runtime);
    const target = {
      body: (selectedActor, spider) => {
        assertActor(selectedActor);
        if (!hasOtherPlayers(runtime))
          return isMonsterActorTargetable(runtime, selectedActor) ? selectedActor : null;
        return resolveMonsterSkillTarget(targeting, spider)?.actor ?? null;
      },
    };
    localPorts.set(runtime, { actor, effects, types, target });
  }
  return localPorts.get(runtime);
}
