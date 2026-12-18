import { createRuntimeDateNowReader } from './runtime-clock.js';

import { selectActorLanding } from './player-landing-selector.js';
import {
  attackEnergyLeechMonster,
  moveEnergyLeechMonster,
  suckEnergyLeechPlayer,
} from '../features/monsters/energy-leech.js';
import { getLocalActor } from './actor-directory.js';
import { hasOtherPlayers, isWorldActor, playerHitBy } from './actor-rules.js';
import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import {
  canMonsterPullActorTo,
  captureMonsterActorTarget,
  isMonsterActorTargetable,
} from './monster-target-lifecycle.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';

const localPorts = new WeakMap();

/** Local compatibility assembly; the extracted leech rules always receive an explicit actor. */
export function getLocalMonsterEnergyLeechPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['dungeonSize', '地牢大小'],
      ['monsterStatuses', '怪物状态表'],
    ])
      Object.defineProperty(world, name, {
        get: () => runtime.state.world[key],
        set: (value) => {
          runtime.state.world[key] = value;
        },
      });
    const data = {};
    Object.defineProperty(data, 'cellTypes', { get: () => runtime.data.单元格类型 });
    const owner = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Energy-leech actor does not match runtime');
    };
    // The pulled or drained player may be another player's body (application/world-actors.js).
    const other = (selectedActor) => isWorldActor(runtime, selectedActor);
    const targeting = getLocalMonsterTargetingScope(runtime);
    const target = {
      canTargetActor: (body) => isMonsterActorTargetable(runtime, body),
      captureActor: (body) => captureMonsterActorTarget(runtime, body),
      canPullTo: (body, x, y) => canMonsterPullActorTo(runtime, body, x, y),
      getPullMovement: (selectedActor, body) => {
        owner(selectedActor);
        // A real independent actor has its own boots/room history. Ordinary and legacy
        // callers keep their original dynamic getCheckMovement callback below.
        return isWorldActor(runtime, body) ? getWorldActorNavigation(runtime, body).canMove : null;
      },
      body: (selectedActor, monster) => {
        owner(selectedActor);
        if (!hasOtherPlayers(runtime))
          return isMonsterActorTargetable(runtime, selectedActor) ? selectedActor : null;
        return resolveMonsterSkillTarget(targeting, monster)?.actor ?? null;
      },
      victim: (selectedActor, monster) => {
        owner(selectedActor);
        const victim = playerHitBy(runtime, monster, selectedActor);
        return isMonsterActorTargetable(runtime, victim) ? victim : null;
      },
    };
    const effects = {
      getStraightPath: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.pathfinding.获取直线路径;
      },
      getCheckMovement: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.movement.检查移动可行性;
      },
      getRandom: (selectedActor) => {
        owner(selectedActor);
        return runtime.state.game.prng;
      },
      getPlanCellEffects: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.effects.计划显示格子特效;
      },
      getAddLog: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.notifications.添加日志;
      },
      getLanding: (selectedActor) => selectActorLanding(runtime, selectedActor),
      getUpdateCamera: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.camera.更新视口;
      },
      getRender: (selectedActor) => {
        owner(selectedActor);
        return runtime.rules.renderer.绘制;
      },
      getNow: (selectedActor) => {
        owner(selectedActor);
        return createRuntimeDateNowReader(runtime);
      },
      getHealthBar: (selectedActor) => {
        owner(selectedActor);
        return (monster) => monster.绘制血条();
      },
      getSpendEnergy: (selectedActor) => {
        if (other(selectedActor))
          return (amount) =>
            spendEnergy(selectedActor, amount, false, {
              getInfiniteEnergy: () =>
                selectedActor.attributes.开发者模式 === true &&
                selectedActor.attributes.调试无限能量 === true,
              getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
              getRefreshEquipment: () => () => undefined,
              getNotify: () => () => undefined,
            });
        owner(selectedActor);
        return (amount) => runtime.rules.energy.扣除能量.call(void 0, amount);
      },
      getShowHud: (selectedActor) => {
        if (other(selectedActor)) return () => undefined;
        owner(selectedActor);
        return runtime.rules.input.触发HUD显示;
      },
    };
    localPorts.set(runtime, { actor, world, data, effects, target });
  }
  return localPorts.get(runtime);
}

export { attackEnergyLeechMonster, moveEnergyLeechMonster, suckEnergyLeechPlayer };
