import { getLocalMonsterTargetingScope } from './monster-targeting.js';

import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { removeMonsterHealthBar } from '../ui/monster-health-bar.js';
import { getLocalActor } from './actor-directory.js';
import { hasOtherPlayers } from './actor-rules.js';
import { isMonsterActorTargetable } from './monster-target-lifecycle.js';

const localPorts = new WeakMap();

function assertActor(expected, actor) {
  if (actor !== expected) throw new TypeError('Monster projectile requires this runtime local actor');
}

export function getLocalMonsterProjectilePorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const targeting = getLocalMonsterTargetingScope(runtime);
    const world = {};
    for (const [name, key] of [
      ['monsters', '所有怪物'],
      ['dungeon', '地牢'],
      ['monsterStatuses', '怪物状态表'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    Object.defineProperty(world, 'dungeonSize', { get: () => runtime.state.world.地牢大小 });
    world.restoreMonsterBackground = (monster) => monster.恢复背景类型();
    world.removeMonster = (monster) => {
      runtime.state.world.所有怪物 = runtime.state.world.所有怪物.filter((entry) => entry !== monster);
    };
    world.removeMonsterStatus = (monster) => runtime.state.world.怪物状态表.delete(monster);

    const data = {};
    Object.defineProperties(data, {
      activeMonsterState: { get: () => runtime.data.怪物状态.活跃 },
      stunColor: {
        get: () => runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.眩晕],
      },
      stunIcon: { get: () => runtime.state.render.图标映射.眩晕 },
    });
    const types = {};
    Object.defineProperties(types, {
      trackingWindMissile: { get: () => runtime.types.追踪风弹弹头 },
      statusEffect: { get: () => runtime.types.状态效果 },
    });

    localPorts.set(runtime, {
      actor,
      world,
      data,
      types,
      targeting: {
        resolve(selectedActor, monster) {
          assertActor(actor, selectedActor);
          return resolveMonsterSkillTarget(targeting, monster);
        },
        /** The body it homes in on (another player's in co-op). */
        body(selectedActor, monster) {
          assertActor(actor, selectedActor);
          if (!hasOtherPlayers(runtime))
            return isMonsterActorTargetable(runtime, selectedActor) ? selectedActor : null;
          return resolveMonsterSkillTarget(targeting, monster)?.actor ?? null;
        },
      },
      effects: {
        getPlanCellEffects(selectedActor) {
          assertActor(actor, selectedActor);
          return runtime.rules.effects.计划显示格子特效;
        },
        getPlayerDamage(selectedActor) {
          assertActor(actor, selectedActor);
          return runtime.rules.combat.伤害玩家;
        },
      },
      ui: { removeHealthBar: removeMonsterHealthBar },
    });
  }
  return localPorts.get(runtime);
}
