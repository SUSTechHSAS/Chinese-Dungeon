import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { getLocalMonsterBombPorts } from './monster-bomb.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, statusTypeFor } from './actor-rules.js';
import { placeItemNearBodyForRuntime } from './player-item-placement.js';
import { captureMonsterActorTarget, captureMonsterActorPresence } from './monster-target-lifecycle.js';
import {
  listMonsterAreaTargets,
  captureMonsterAreaSource,
  captureMonsterAreaPet,
} from './monster-area-targets.js';

const localPorts = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Archmage spells require this runtime local actor');
}

function createPorts(runtime) {
  const ports = {
    world: {},
    data: {},
    types: {
      getBomb(actor) {
        requireLocalActor(runtime, actor);
        return runtime.types.炸弹;
      },
      getFireItem(actor) {
        requireLocalActor(runtime, actor);
        return runtime.types.火焰物品;
      },
      // The frost victim may be another player's body (application/world-actors.js).
      getStatusEffect(actor) {
        if (isWorldActor(runtime, actor)) return statusTypeFor(runtime, actor);
        requireLocalActor(runtime, actor);
        return runtime.types.状态效果;
      },
    },
    target: {
      captureActor: (target) => captureMonsterActorTarget(runtime, target),
      captureActorPresence: (target) => captureMonsterActorPresence(runtime, target),
      capturePet: (owner, pet) => captureMonsterAreaPet(runtime, owner, pet),
      captureSource: (_actor, monster) => captureMonsterAreaSource(runtime, monster),
      listAreaTargets: (actor) => {
        requireLocalActor(runtime, actor);
        return listMonsterAreaTargets(runtime);
      },
      resolveSkillTarget(actor, monster) {
        requireLocalActor(runtime, actor);
        return resolveMonsterSkillTarget(getLocalMonsterTargetingScope(runtime), monster);
      },
    },
    effects: {
      getTargetPath(actor, monster) {
        requireLocalActor(runtime, actor);
        return monster.计算目标路径;
      },
      getPlanCellEffects(actor) {
        requireLocalActor(runtime, actor);
        return runtime.rules.effects.计划显示格子特效;
      },
      placeBombNearActor(actor, bomb, body = actor) {
        requireLocalActor(runtime, actor);
        if (body !== actor && isWorldActor(runtime, body))
          return placeItemNearBodyForRuntime(runtime, body, bomb, false);
        const placeNearActor = getLocalMonsterBombPorts(runtime).effects.getPlaceNearPlayer(actor);
        return placeNearActor(actor, bomb);
      },
      getBombUse(actor, bomb) {
        requireLocalActor(runtime, actor);
        return bomb.使用;
      },
      getLog(actor) {
        requireLocalActor(runtime, actor);
        return runtime.rules.notifications.添加日志;
      },
      getPlayerDamage(actor) {
        requireLocalActor(runtime, actor);
        return runtime.rules.combat.伤害玩家;
      },
      getRender(actor) {
        requireLocalActor(runtime, actor);
        return runtime.rules.renderer.绘制;
      },
    },
  };
  Object.defineProperties(ports.world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    weather: { get: () => runtime.state.world.当前天气效果 },
    dungeonSize: { get: () => runtime.state.world.地牢大小 },
    currentFloor: { get: () => runtime.state.world.当前层数 },
    icons: { get: () => runtime.state.render.图标映射 },
    allTimers: {
      get: () => runtime.state.world.所有计时器,
      set: (value) => {
        runtime.state.world.所有计时器 = value;
      },
    },
  });
  Object.defineProperties(ports.data, {
    cellTypes: { get: () => runtime.data.单元格类型 },
    colors: { get: () => runtime.data.颜色表 },
  });
  return ports;
}

/** Local compatibility assembly only; it adds no remote actor provider. */
export function getLocalMonsterArchmageSpellPorts(runtime, actor) {
  requireLocalActor(runtime, actor);
  if (!localPorts.has(runtime)) localPorts.set(runtime, createPorts(runtime));
  return localPorts.get(runtime);
}
