import { createLocalStatusEffectType } from './player-status-effect.js';
import { syncDormantWaterMonsterIcon } from '../ui/water-monster.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, playerBodies, playerHitBy, statusTypeFor } from './actor-rules.js';
import { canMonsterPullActorTo, captureMonsterActorTarget, isMonsterActorTargetable } from './monster-target-lifecycle.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActorPetPresent } from './world-actor-presence.js';

const localPorts = new WeakMap();

/** Local legacy-runtime assembly; water rules consume an explicit actor and capabilities. */
export function getLocalMonsterWaterPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const assertLocalActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Water monster actor does not match runtime');
    };
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['dungeonSize', '地牢大小'],
    ]) {
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    }
    const data = {};
    for (const [name, key] of [
      ['environments', '环境类型'],
      ['cellTypes', '单元格类型'],
      ['monsterStatuses', '怪物状态'],
    ]) {
      Object.defineProperty(data, name, { get: () => runtime.data[key] });
    }
    Object.defineProperty(data, 'poisonColor', {
      get: () => runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.中毒],
    });
    let statusType;
    // The player in the water or hit may be another player's body (application/world-actors.js).
    const target = {
      bodies: (selectedActor) => {
        assertLocalActor(selectedActor);
        return playerBodies(runtime).filter((body) => isMonsterActorTargetable(runtime, body));
      },
      victim: (selectedActor, monster) => {
        assertLocalActor(selectedActor);
        const victim = playerHitBy(runtime, monster, selectedActor);
        return isMonsterActorTargetable(runtime, victim) ? victim : null;
      },
      capturePetVictim: (selectedActor, monster) => {
        assertLocalActor(selectedActor);
        const pet = monster.目标;
        if (!(runtime.players instanceof ActorDirectory) ||
          typeof runtime.types.宠物 !== 'function' || !(pet instanceof runtime.types.宠物)) return null;
        const owner = playerBodies(runtime).find((body) =>
          isMonsterActorTargetable(runtime, body) && isWorldActorPetPresent(runtime, body, pet));
        const bodyCurrent = owner ? captureMonsterActorTarget(runtime, owner) : () => false;
        return {
          actor: owner,
          current: () => bodyCurrent() && isWorldActorPetPresent(runtime, owner, pet) &&
            pet.自定义数据.get('当前生命值') > 0,
        };
      },
      canTargetActor: (body) => isMonsterActorTargetable(runtime, body),
      canPullTo: (body, x, y) => canMonsterPullActorTo(runtime, body, x, y),
      captureActor: (body) => captureMonsterActorTarget(runtime, body),
    };
    const effects = {
      getCheckAdjacentMove: () => runtime.rules.portals.快速检查相邻移动,
      getPositionAvailable: (selectedActor) => {
        assertLocalActor(selectedActor);
        return runtime.rules.placement.位置是否可用;
      },
      getNotify: (selectedActor) => {
        assertLocalActor(selectedActor);
        return runtime.rules.notifications.显示通知;
      },
      getLanding: (selectedActor) => {
        assertLocalActor(selectedActor);
        return runtime.rules.turns.处理玩家着陆效果;
      },
      getUpdateCamera: (selectedActor) => {
        assertLocalActor(selectedActor);
        return runtime.rules.camera.更新视口;
      },
      getHealthBar: (selectedActor) => {
        assertLocalActor(selectedActor);
        return (monster) => monster.绘制血条();
      },
      getStatusType: (selectedActor) => {
        if (isWorldActor(runtime, selectedActor)) return statusTypeFor(runtime, selectedActor);
        assertLocalActor(selectedActor);
        statusType ??= createLocalStatusEffectType(runtime);
        return statusType;
      },
      getLog: (selectedActor) => {
        assertLocalActor(selectedActor);
        return runtime.rules.notifications.添加日志;
      },
    };
    const view = {
      getWaterIcon: () => runtime.state.render.图标映射.水怪,
      getSlowIcon: () => runtime.state.render.图标映射.缓慢,
      syncDormantIcon: (monster) =>
        syncDormantWaterMonsterIcon(monster, runtime.state.game.游戏状态, runtime.state.render.图标映射.水怪),
    };
    const types = {};
    Object.defineProperty(types, 'pet', { get: () => runtime.types.宠物 });
    localPorts.set(runtime, { actor, world, data, effects, types, view, target });
  }
  return localPorts.get(runtime);
}
