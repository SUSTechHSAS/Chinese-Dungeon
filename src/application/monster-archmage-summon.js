import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Archmage summon requires this runtime local actor');
}

function createPorts(runtime, Archmage) {
  const ports = {
    actor: getLocalActor(runtime),
    world: {},
    data: {},
    types: {
      archmage: Archmage,
      getMinotaur(actor) {
        requireLocalActor(runtime, actor);
        return runtime.types.米诺陶;
      },
      getTombstone(actor) {
        requireLocalActor(runtime, actor);
        return runtime.types.墓碑;
      },
      getThroneGuardian(actor) {
        requireLocalActor(runtime, actor);
        return runtime.types.王座守护者;
      },
      getRoyalGuard(actor) {
        requireLocalActor(runtime, actor);
        return runtime.types.皇家守卫;
      },
      getRevivingMonster(actor) {
        requireLocalActor(runtime, actor);
        return runtime.types.复活怪物;
      },
      getGiantMonster(actor) {
        requireLocalActor(runtime, actor);
        return runtime.types.巨人怪物;
      },
      getTrackingWindMissileHead(actor) {
        requireLocalActor(runtime, actor);
        return runtime.types.追踪风弹弹头;
      },
      getCentipedePart(actor) {
        requireLocalActor(runtime, actor);
        return runtime.types.蜈蚣部位;
      },
      getActiveMonsterState(actor) {
        requireLocalActor(runtime, actor);
        return runtime.data.怪物状态.活跃;
      },
    },
    target: {
      resolveSkillTarget(actor, monster) {
        requireLocalActor(runtime, actor);
        return resolveMonsterSkillTarget(getLocalMonsterTargetingScope(runtime), monster);
      },
    },
    entity: {
      getPositionLegal(actor, monster) {
        requireLocalActor(runtime, actor);
        return monster.位置合法;
      },
      getTerrainEffect(actor, monster) {
        requireLocalActor(runtime, actor);
        return monster.处理地形效果;
      },
    },
    effects: {
      getRandom(actor) {
        requireLocalActor(runtime, actor);
        return runtime.state.game.prng;
      },
      getPlaceMonster(actor) {
        requireLocalActor(runtime, actor);
        return runtime.rules.placement.放置怪物到单元格;
      },
      getPlanCellEffects(actor) {
        requireLocalActor(runtime, actor);
        return runtime.rules.effects.计划显示格子特效;
      },
      getLog(actor) {
        requireLocalActor(runtime, actor);
        return runtime.rules.notifications.添加日志;
      },
      getNotify(actor) {
        requireLocalActor(runtime, actor);
        return runtime.rules.notifications.显示通知;
      },
    },
  };

  Object.defineProperties(ports.world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    roomMap: { get: () => runtime.state.world.房间地图 },
    monsterPool: { get: () => runtime.state.world.怪物池 },
  });
  return ports;
}

/** Local compatibility assembly only; it authorizes no remote actor provider. */
export function getLocalMonsterArchmageSummonPorts(runtime, actor, Archmage) {
  requireLocalActor(runtime, actor);
  if (!localPorts.has(runtime)) localPorts.set(runtime, createPorts(runtime, Archmage));
  return localPorts.get(runtime);
}
