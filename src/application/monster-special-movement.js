import { createRuntimeDateNowReader, runtimeDateNow } from './runtime-clock.js';

import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { getLocalMonsterNavigationPorts } from './monster-navigation.js';
import { findMonsterEscape, findMonsterPath } from '../features/monsters/navigation.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { moveMonsterOnGrid } from '../world/monster-movement.js';
import { getLocalActor } from './actor-directory.js';
import { hasOtherPlayers } from './actor-rules.js';
import { isMonsterActorTargetable } from './monster-target-lifecycle.js';

const localPorts = new WeakMap();

/** Local compatibility assembly only; the extracted rules always receive this actor and its ports. */
export function getLocalMonsterSpecialMovementPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const targeting = getLocalMonsterTargetingScope(runtime);
    const { ports: navigationPorts } = getLocalMonsterNavigationPorts(runtime, actor);
    const world = {
      get 地牢大小() {
        return runtime.state.world.地牢大小;
      },
      get 地牢() {
        return runtime.state.world.地牢;
      },
      get 房间地图() {
        return runtime.state.world.房间地图;
      },
      get 房间列表() {
        return runtime.state.world.房间列表;
      },
      get 怪物状态表() {
        return runtime.state.world.怪物状态表;
      },
      moveMonster: (monster, oldX, oldY, x, y) =>
        moveMonsterOnGrid(monster, oldX, oldY, x, y, {
          getWorld: () => runtime.state.world,
          getCellTypes: () => runtime.data.单元格类型,
          getNow: () => runtimeDateNow(runtime),
        }),
    };
    localPorts.set(runtime, {
      actor,
      world,
      get data() {
        return runtime.data;
      },
      navigation: {
        findPath: (selectedActor, monster, x, y) =>
          findMonsterPath(selectedActor, monster, x, y, navigationPorts),
        findEscape: (selectedActor, monster, x, y, range) =>
          findMonsterEscape(selectedActor, monster, x, y, range, navigationPorts),
      },
      effects: {
        getRandom: () => runtime.state.game.prng,
        getCheckMovement: () => runtime.rules.movement.检查移动可行性,
        getCheckStraightMovement: () => runtime.rules.movement.检查直线移动可行性,
        getPositionAvailable: () => runtime.rules.placement.位置是否可用,
        getMoveDirection: () => runtime.rules.geometry.getMoveDirection,
        getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
        getAddLog: () => runtime.rules.notifications.添加日志,
        getPlanCellEffects: () => runtime.rules.effects.计划显示格子特效,
      },
      get types() {
        return runtime.types;
      },
      teleport: {
        actor,
        world: {
          get dungeon() {
            return runtime.state.world.地牢;
          },
          get dungeonSize() {
            return runtime.state.world.地牢大小;
          },
          get monsterStatuses() {
            return runtime.state.world.怪物状态表;
          },
          get monsterAnimationState() {
            return runtime.state.world.怪物动画状态;
          },
          get roomMap() {
            return runtime.state.world.房间地图;
          },
        },
        data: {
          get monsterCell() {
            return runtime.data.单元格类型.怪物;
          },
        },
        types: {
          isSniperGoldGun: (source) => source instanceof runtime.types.狙击金币枪,
        },
        target: {
          resolveSkillTarget(selectedActor, monster) {
            requireTeleportActor(actor, selectedActor);
            return resolveMonsterSkillTarget(targeting, monster);
          },
          /** The body it hunts (another player's in co-op). */
          body(selectedActor, monster) {
            requireTeleportActor(actor, selectedActor);
            if (!hasOtherPlayers(runtime))
              return isMonsterActorTargetable(runtime, selectedActor) ? selectedActor : null;
            return resolveMonsterSkillTarget(targeting, monster)?.actor ?? null;
          },
        },
        effects: {
          getRandom(selectedActor) {
            requireTeleportActor(actor, selectedActor);
            return runtime.state.game.prng;
          },
          getPositionAvailable(selectedActor) {
            requireTeleportActor(actor, selectedActor);
            return runtime.rules.placement.位置是否可用;
          },
          getStraightMovementCheck(selectedActor) {
            requireTeleportActor(actor, selectedActor);
            return runtime.rules.movement.检查直线移动可行性;
          },
          getPlayerDamage(selectedActor) {
            requireTeleportActor(actor, selectedActor);
            return runtime.rules.combat.伤害玩家;
          },
          getPlanCellEffects(selectedActor) {
            requireTeleportActor(actor, selectedActor);
            return runtime.rules.effects.计划显示格子特效;
          },
          getLog(selectedActor) {
            requireTeleportActor(actor, selectedActor);
            return runtime.rules.notifications.添加日志;
          },
          getNow(selectedActor) {
            requireTeleportActor(actor, selectedActor);
            return createRuntimeDateNowReader(runtime);
          },
        },
      },
    });
  }
  return localPorts.get(runtime);
}

function requireTeleportActor(expected, actual) {
  if (actual !== expected) throw new TypeError('Teleport monster action requires this runtime local actor');
}
