import { runtimeDateNow } from './runtime-clock.js';

import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { chooseMonsterTarget, findNearestMonsterTarget } from '../features/monsters/targeting.js';
import { moveMonsterOnGrid } from '../world/monster-movement.js';
import { hideTornadoHealthBar, removeTornadoHealthBar } from '../ui/tornado-minion.js';
import { getLocalActor } from './actor-directory.js';
import { bodyAt, isWorldActor, playerBodies, statusTypeFor } from './actor-rules.js';
import { captureMonsterActorTarget, isMonsterActorTargetable } from './monster-target-lifecycle.js';

const localPorts = new WeakMap();

export function getLocalTornadoPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const targetingPorts = getLocalMonsterTargetingScope(runtime).ports;
    const assertActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Tornado capability requires the runtime local actor');
    };
    const world = {};
    for (const [name, key] of [
      ['dungeonSize', '地牢大小'],
      ['dungeon', '地牢'],
      ['roomMap', '房间地图'],
      ['monsterStatuses', '怪物状态表'],
      ['monsterAnimations', '怪物动画状态'],
      ['allTimers', '所有计时器'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    Object.defineProperty(world, 'allMonsters', {
      get: () => runtime.state.world.所有怪物,
      set: (monsters) => {
        runtime.state.world.所有怪物 = monsters;
      },
    });
    world.moveMonster = (monster, oldX, oldY, x, y) =>
      moveMonsterOnGrid(monster, oldX, oldY, x, y, {
        getWorld: () => runtime.state.world,
        getCellTypes: () => runtime.data.单元格类型,
        getNow: () => runtimeDateNow(runtime),
      });

    const data = {};
    Object.defineProperty(data, 'monsterStates', { get: () => runtime.data.怪物状态 });
    Object.defineProperty(data, 'blockingBackgroundTypes', {
      get: () => [runtime.data.单元格类型.墙壁, runtime.data.单元格类型.上锁的门],
    });
    const types = {};
    for (const [name, key] of [
      ['tornadoItem', '旋风物品'],
      ['statusEffect', '状态效果'],
    ])
      Object.defineProperty(types, name, { get: () => runtime.types[key] });

    localPorts.set(runtime, {
      actor,
      world,
      data,
      types,
      targeting: {
        canTargetActor: (body) => isMonsterActorTargetable(runtime, body),
        captureActor: (body) => captureMonsterActorTarget(runtime, body),
        // Every player body is a target (the directory; one local actor in single player).
        choose: (selectedActor, monster) => {
          assertActor(selectedActor);
          const scope = { actor: selectedActor, actors: playerBodies(runtime), ports: targetingPorts };
          if (targetingPorts.world.怪物状态表.get(monster)?.类型 === '魅惑')
            return findNearestMonsterTarget(scope, monster);
          return chooseMonsterTarget(scope, monster);
        },
        /** The player standing on (x, y), or the actor when nobody does. */
        bodyAt: (selectedActor, x, y) => {
          assertActor(selectedActor);
          const body = bodyAt(runtime, { x, y }, selectedActor);
          return isMonsterActorTargetable(runtime, body) ? body : null;
        },
      },
      navigation: {
        findTargetPath: (selectedActor, monster, x, y) => {
          assertActor(selectedActor);
          return Reflect.apply(monster.计算目标路径, monster, [x, y]);
        },
      },
      movement: {
        plan: (selectedActor, monster, dx, dy) => {
          assertActor(selectedActor);
          return Reflect.apply(monster.规划移动路径, monster, [dx, dy]);
        },
      },
      effects: {
        getRandom: (selectedActor) => {
          assertActor(selectedActor);
          return runtime.state.game.prng;
        },
        getPositionAvailable: (selectedActor) => {
          assertActor(selectedActor);
          return runtime.rules.placement.位置是否可用;
        },
        getPlaceMonster: (selectedActor) => {
          assertActor(selectedActor);
          return runtime.rules.placement.放置怪物到单元格;
        },
        getAddLog: (selectedActor) => {
          assertActor(selectedActor);
          return runtime.rules.notifications.添加日志;
        },
        getPlanCellEffects: (selectedActor) => {
          assertActor(selectedActor);
          return runtime.rules.effects.计划显示格子特效;
        },
        getPlaceItem: (selectedActor) => {
          assertActor(selectedActor);
          return runtime.rules.placement.放置物品到单元格;
        },
        getDrawWorld: (selectedActor) => {
          assertActor(selectedActor);
          return runtime.rules.renderer.绘制;
        },
        getAnimationsEnabled: (selectedActor) => {
          assertActor(selectedActor);
          return () => runtime.state.render.切换动画;
        },
        getStatusType: (selectedActor) => {
          if (isWorldActor(runtime, selectedActor)) return statusTypeFor(runtime, selectedActor);
          assertActor(selectedActor);
          return runtime.types.状态效果;
        },
        getStunColor: (selectedActor) => {
          assertActor(selectedActor);
          return runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.眩晕];
        },
        getStunIcon: (selectedActor) => {
          assertActor(selectedActor);
          return runtime.state.render.图标映射.眩晕;
        },
      },
      ui: {
        hideHealthBar: hideTornadoHealthBar,
        removeHealthBar: removeTornadoHealthBar,
      },
    });
  }
  return localPorts.get(runtime);
}
