import { createRuntimeDateNowReader } from './runtime-clock.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { getLocalMonsterTargetingScope } from './monster-targeting.js';

import { resolvePetCombatContext } from './pet-combat.js';
import { getLocalActor } from './actor-directory.js';
import { presentWorldActors } from './world-actor-presence.js';
import { isWorldActor, statusTypeFor } from './actor-rules.js';
import { captureMonsterActorTarget, captureMonsterActorPresence } from './monster-target-lifecycle.js';
import {
  listMonsterAreaTargets,
  captureMonsterAreaSource,
  captureMonsterAreaPet,
} from './monster-area-targets.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for Minotaur targeting and skill capabilities. */
export function getLocalMonsterMinotaurPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const targeting = getLocalMonsterTargetingScope(runtime);
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['monsterAnimations', '怪物动画状态'],
      ['allTimers', '所有计时器'],
    ]) {
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    }
    Object.defineProperty(world, 'dungeonSize', { get: () => runtime.state.world.地牢大小 });
    Object.defineProperty(world, 'currentFloor', { get: () => runtime.state.world.当前层数 });

    const data = {};
    Object.defineProperties(data, {
      cellTypes: { get: () => runtime.data.单元格类型 },
      effectColorNumbers: { get: () => runtime.data.效果颜色编号映射 },
      effectNameNumbers: { get: () => runtime.data.效果名称编号映射 },
      effectIcons: { get: () => runtime.state.render.图标映射 },
    });

    const requireActor = (selectedActor) => {
      if (selectedActor !== actor)
        throw new TypeError('Minotaur capability requires this runtime local actor');
    };
    const types = {
      getBlackObsidian: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.types.黑曜石;
      },
      getHealingPotion: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.types.治疗药水;
      },
      getPoisonItem: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.types.毒液物品;
      },
      getTemporaryWallTimer: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.types.临时墙壁计时器;
      },
      // A stomp stuns its victim, which may be another player's body (application/world-actors.js).
      getStatusEffect: (selectedActor) => {
        if (isWorldActor(runtime, selectedActor)) return statusTypeFor(runtime, selectedActor);
        requireActor(selectedActor);
        return runtime.types.状态效果;
      },
      getMonster: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.types.怪物;
      },
    };

    const effects = {
      getRandom: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.state.game.prng;
      },
      getPositionAvailable: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.rules.placement.位置是否可用;
      },
      getPlaceItem: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.rules.placement.放置物品到单元格;
      },
      getPlayerDamage: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.rules.combat.伤害玩家;
      },
      getPlanCellEffects: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.rules.effects.计划显示格子特效;
      },
      getLog: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.rules.notifications.添加日志;
      },
      getNotify: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.rules.notifications.显示通知;
      },
      getMoveDirection: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.rules.pathfinding.获取移动方向;
      },
      getLineCells: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.rules.geometry.获取直线格子;
      },
      getBuildWalls: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.rules.rooms.生成墙壁;
      },
      getRender: (selectedActor) => {
        requireActor(selectedActor);
        return runtime.rules.renderer.绘制;
      },
      getNow: (selectedActor) => {
        requireActor(selectedActor);
        return createRuntimeDateNowReader(runtime);
      },
      getDamagePet: (selectedActor, pet) => {
        if (!isWorldActor(runtime, selectedActor)) requireActor(selectedActor);
        const scope = resolvePetCombatContext(pet, runtime);
        if (scope.actor !== selectedActor)
          throw new TypeError('Minotaur pet target does not belong to the selected actor');
        return scope.ports.effects.getDamagePet(selectedActor, pet);
      },
    };

    localPorts.set(runtime, {
      actor,
      world,
      data,
      types,
      effects,
      target: {
        listWallBodies: () =>
          runtime.players?.localIsObserver === true ? presentWorldActors(runtime) : [actor],
        captureActor: (target) => captureMonsterActorTarget(runtime, target),
        captureActorPresence: (target) => captureMonsterActorPresence(runtime, target),
        captureSource: (_selectedActor, monster) =>
          runtime.players?.localIsObserver === true ? captureMonsterAreaSource(runtime, monster) : () => true,
        capturePet: (owner, pet) =>
          runtime.players?.localIsObserver === true ? captureMonsterAreaPet(runtime, owner, pet) : () => true,
        listAreaTargets: () =>
          runtime.players?.localIsObserver === true
            ? listMonsterAreaTargets(runtime)
            : [{ actor, position: actor.position, pets: actor.activePets }],
        resolve(selectedActor, monster) {
          requireActor(selectedActor);
          return resolveMonsterSkillTarget(targeting, monster);
        },
      },
    });
  }
  return localPorts.get(runtime);
}
