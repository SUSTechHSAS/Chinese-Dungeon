import { runtimeDateNow } from './runtime-clock.js';

import { getLocalMonsterNavigationPorts } from './monster-navigation.js';
import { findMonsterEscape, findMonsterPath } from '../features/monsters/navigation.js';
import { moveMonsterOnGrid } from '../world/monster-movement.js';
import { getLocalActor } from './actor-directory.js';
import { nearestTargetableMonsterActor } from './monster-target-lifecycle.js';

const localPorts = new WeakMap();

function requireLocalActor(expected, actual) {
  if (actual !== expected) throw new TypeError('Summoner action requires this runtime local actor');
}

function select(actor, selectedActor, readCapability) {
  requireLocalActor(actor, selectedActor);
  return readCapability();
}

/** Local compatibility assembly for summoning rules; no remote actor is registered here. */
export function getLocalMonsterSummonerPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const { ports: navigationPorts } = getLocalMonsterNavigationPorts(runtime, actor);
    localPorts.set(runtime, {
      actor,
      world: {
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
      },
      targeting: {
        /** The nearest player still standing (the local player always counts). */
        nearest(selectedActor, monster) {
          requireLocalActor(actor, selectedActor);
          return nearestTargetableMonsterActor(runtime, monster.x, monster.y);
        },
      },
      navigation: {
        findPath(selectedActor, monster, x, y) {
          requireLocalActor(actor, selectedActor);
          return findMonsterPath(selectedActor, monster, x, y, navigationPorts);
        },
        findEscape(selectedActor, monster, x, y, range) {
          requireLocalActor(actor, selectedActor);
          return findMonsterEscape(selectedActor, monster, x, y, range, navigationPorts);
        },
      },
      data: {
        get 单元格类型() {
          return runtime.data.单元格类型;
        },
        get 怪物状态() {
          return runtime.data.怪物状态;
        },
      },
      effects: {
        getRandom(selectedActor) {
          return select(actor, selectedActor, () => runtime.state.game.prng);
        },
        getCheckMovement(selectedActor) {
          return select(actor, selectedActor, () => runtime.rules.movement.检查移动可行性);
        },
        getCheckStraightMovement(selectedActor) {
          return select(actor, selectedActor, () => runtime.rules.movement.检查直线移动可行性);
        },
        getPositionAvailable(selectedActor) {
          return select(actor, selectedActor, () => runtime.rules.placement.位置是否可用);
        },
        getMoveDirection(selectedActor) {
          return select(actor, selectedActor, () => runtime.rules.geometry.getMoveDirection);
        },
        getPlaceMonster(selectedActor) {
          return select(actor, selectedActor, () => runtime.rules.placement.放置怪物到单元格);
        },
        getAddLog(selectedActor) {
          return select(actor, selectedActor, () => runtime.rules.notifications.添加日志);
        },
        getPlanCellEffects(selectedActor) {
          return select(actor, selectedActor, () => runtime.rules.effects.计划显示格子特效);
        },
      },
    });
  }
  return localPorts.get(runtime);
}
