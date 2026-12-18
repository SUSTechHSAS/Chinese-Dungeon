import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { nearestTargetableMonsterActor } from './monster-target-lifecycle.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for disguised-monster reveal and ambush. */
export function getLocalMonsterDisguisePorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const assertActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Disguise actor does not match runtime');
    };
    const targetingScope = getLocalMonsterTargetingScope(runtime);
    const effects = {
      getNotification: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.notifications.显示通知;
      },
      getLog: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.notifications.添加日志;
      },
      getDamageActor: (selectedActor) => {
        assertActor(selectedActor);
        return (damage, monster, targetActor) =>
          runtime.rules.combat.伤害玩家.call(void 0, damage, monster, targetActor);
      },
      getHealthBar: (selectedActor) => {
        assertActor(selectedActor);
        return (monster) => monster.绘制血条();
      },
      getRender: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.rules.renderer.绘制;
      },
    };
    const data = {};
    Object.defineProperties(data, {
      disguisedMonsterIcon: { get: () => runtime.state.render.图标映射.伪装怪物 },
      activeMonsterState: { get: () => runtime.data.怪物状态.活跃 },
    });
    localPorts.set(runtime, {
      actor,
      data,
      effects,
      targeting: {
        resolve: (selectedActor, monster) => {
          assertActor(selectedActor);
          const target = resolveMonsterSkillTarget(targetingScope, monster);
          if (target && target.actor !== actor && !isWorldActor(runtime, target.actor))
            throw new TypeError('Disguise local adapter cannot execute a foreign target');
          return target;
        },
        /** The nearest player still standing (the local player always counts). */
        nearest: (selectedActor, monster) => {
          assertActor(selectedActor);
          return nearestTargetableMonsterActor(runtime, monster.x, monster.y);
        },
      },
    });
  }
  return localPorts.get(runtime);
}
