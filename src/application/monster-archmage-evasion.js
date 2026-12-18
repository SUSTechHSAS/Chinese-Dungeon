import {
  castArchmageClone,
  castArchmageInvisibility,
  moveArchmageWhileInvisible,
} from '../features/monsters/archmage-evasion.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Archmage evasion requires this runtime local actor');
}

function getPorts(runtime, Archmage) {
  if (!localPorts.has(runtime)) {
    const check = (actor) => requireLocalActor(runtime, actor);
    localPorts.set(runtime, {
      world: {
        getDungeon(actor) {
          check(actor);
          return runtime.state.world.地牢;
        },
        getMonsters(actor) {
          check(actor);
          return runtime.state.world.所有怪物;
        },
        setMonsters(actor, monsters) {
          check(actor);
          runtime.state.world.所有怪物 = monsters;
        },
      },
      data: {
        getMonsterCellType(actor) {
          check(actor);
          return runtime.data.单元格类型.怪物;
        },
      },
      types: {
        getArchmage(actor) {
          check(actor);
          return Archmage;
        },
      },
      render: {
        getSwitchAnimation(actor) {
          check(actor);
          return runtime.state.render.切换动画;
        },
        getCameraTargetX(actor) {
          check(actor);
          return runtime.state.render.相机目标X;
        },
        getCameraTargetY(actor) {
          check(actor);
          return runtime.state.render.相机目标Y;
        },
        getCellSize(actor) {
          check(actor);
          return runtime.state.game.单元格大小;
        },
      },
      view: {
        getCanvas(actor) {
          check(actor);
          return runtime.view.canvas;
        },
      },
      effects: {
        getRandom(actor) {
          check(actor);
          return runtime.state.game.prng;
        },
        getLog(actor) {
          check(actor);
          return runtime.rules.notifications.添加日志;
        },
        getNotification(actor) {
          check(actor);
          return runtime.rules.notifications.显示通知;
        },
        getGridEffect(actor) {
          check(actor);
          return runtime.rules.effects.计划显示格子特效;
        },
        getPlaceNearbyMonster(actor) {
          check(actor);
          return runtime.rules.placement.放置附近怪物;
        },
      },
      entities: {
        getMethod(actor, monster, name) {
          check(actor);
          return monster[name];
        },
        isActorBoundMethod(actor, _monster, name, method) {
          check(actor);
          return ['选择逃离目标', '尝试移动'].includes(name) && method === Archmage.prototype[name];
        },
      },
    });
  }
  return localPorts.get(runtime);
}

export function getLocalMonsterArchmageEvasionPorts(runtime, actor, Archmage) {
  requireLocalActor(runtime, actor);
  return getPorts(runtime, Archmage);
}

export function castLocalArchmageInvisibility(runtime, actor, monster, Archmage) {
  return castArchmageInvisibility(
    actor,
    monster,
    getLocalMonsterArchmageEvasionPorts(runtime, actor, Archmage),
  );
}

export function castLocalArchmageClone(runtime, actor, monster, Archmage) {
  return castArchmageClone(actor, monster, getLocalMonsterArchmageEvasionPorts(runtime, actor, Archmage));
}

export function moveLocalArchmageWhileInvisible(runtime, actor, monster, Archmage) {
  const ports = getLocalMonsterArchmageEvasionPorts(runtime, actor, Archmage);
  const method = monster.隐身移动;
  if (method !== Archmage.prototype.隐身移动) return method.call(monster);
  return moveArchmageWhileInvisible(actor, monster, ports);
}
