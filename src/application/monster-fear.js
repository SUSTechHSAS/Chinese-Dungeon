import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { selectActorLanding } from './player-landing-selector.js';
import { createLocalStatusEffectType } from './player-status-effect.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { attackFearMonster } from '../features/monsters/fear.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, messageFor, statusTypeFor } from './actor-rules.js';
import { canMonsterPullActorTo, captureMonsterActorTarget } from './monster-target-lifecycle.js';

const localPorts = new WeakMap();

/** Local-only compatibility assembly for the fear-monster player/monster attack branches. */
export function getLocalMonsterFearPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const targeting = getLocalMonsterTargetingScope(runtime);
    const owner = (selectedActor) => {
      if (selectedActor !== actor && !isWorldActor(runtime, selectedActor))
        throw new TypeError('Fear-monster actor does not match runtime');
    };
    const other = (selectedActor) => isWorldActor(runtime, selectedActor);
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['dungeonSize', '地牢大小'],
      ['monsterStatuses', '怪物状态表'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    world.playerAt = (x, y, except) => !canMonsterPullActorTo(runtime, except, x, y);
    const data = {
      get fearColor() {
        return runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.恐惧];
      },
      get fearIcon() {
        return runtime.state.render.图标映射.恐惧;
      },
      get cellTypes() {
        return runtime.data.单元格类型;
      },
    };
    const effects = {
      getCheckLineOfSight: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.pathfinding.检查视线;
      },
      getCheckMovement: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.movement.检查移动可行性;
      },
      getDamageActor: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.combat.伤害玩家;
      },
      getStatusType: (selectedActor) => {
        owner(selectedActor);
        return other(selectedActor)
          ? statusTypeFor(runtime, selectedActor)
          : createLocalStatusEffectType(runtime);
      },
      getPlanCellEffects: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.effects.计划显示格子特效;
      },
      getRandom: (selectedActor) => {
        owner(selectedActor);
        return runtime.state.game.prng;
      },
      getLanding: (selectedActor) => {
        owner(selectedActor);
        return selectActorLanding(runtime, selectedActor);
      },
      getUpdateCamera: (selectedActor) => {
        owner(selectedActor);
        return other(selectedActor) ? () => undefined : runtime.rules.camera.更新视口;
      },
      getLog: (selectedActor) => {
        owner(selectedActor);
        return messageFor(runtime, selectedActor, runtime.rules.notifications.添加日志);
      },
      getRender: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.renderer.绘制;
      },
    };
    localPorts.set(runtime, {
      actor,
      world,
      data,
      effects,
      targeting: {
        captureActor: (target) => captureMonsterActorTarget(runtime, target),
        resolve: (selectedActor, monster) => {
          owner(selectedActor);
          const target = resolveMonsterSkillTarget(targeting, monster);
          if (target && target.actor !== actor && !other(target.actor))
            throw new TypeError('Fear-monster local adapter cannot execute a foreign target');
          return target;
        },
      },
    });
  }
  return localPorts.get(runtime);
}

export { attackFearMonster };
