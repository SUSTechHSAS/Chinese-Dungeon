import { getLocalPlayerItemUse } from './player-item-use.js';
import { getLocalGameEventForRuntime } from './game-events.js';
import { getLocalPlayerTargetQuery } from './player-navigation.js';
import { selectActorLanding } from './player-landing-selector.js';
import { interactActor } from '../features/player/actor-interaction.js';
import { isActorInteractionTarget } from '../entities/npcs/自定义NPC.js';
import { isLocalPlantInteractionTarget } from './plants.js';
import { getLocalShrineInteractionForRuntime, isLocalShrineInteractionTarget } from './item-shrine.js';
import { isLocalPlacedObstacleInteractionTarget } from './obstacles.js';
import { isLocalObsidianInteractionTarget } from './obsidian.js';
import { isLocalColorSwitchInteractionTarget } from './switch-mechanisms.js';
import {
  getLocalCleansingStoneInteractionForRuntime,
  isLocalCleansingStoneInteractionTarget,
} from './item-cleansing-stone.js';
import { getLocalSignInteractionForRuntime, isLocalSignInteractionTarget } from './item-sign.js';
import {
  getLocalCheckpointInteractionForRuntime,
  isLocalCheckpointInteractionTarget,
} from './item-checkpoint.js';
import {
  getLocalWishingWellInteractionForRuntime,
  isLocalWishingWellInteractionTarget,
} from './item-wishing-well.js';
import { getLocalFenceInteractionForRuntime, isLocalFenceInteractionTarget } from './fences.js';
import {
  getLocalKeyInteractionForRuntime,
  getLocalDoorUnlockForRuntime,
  isLocalKeyInteractionTarget,
  isLocalDoorUnlockTarget,
} from './door-interaction.js';
import { getLocalThornBushInteractionForRuntime, isLocalThornBushInteractionTarget } from './item-thorn.js';
import {
  getLocalAltarAttackForRuntime,
  getLocalAltarInteractionForRuntime,
  isLocalAltarInteractionTarget,
} from './item-altars.js';
import {
  getLocalSpecialObjectInteractionForRuntime,
  isLocalSpecialObjectInteractionTarget,
} from './item-special-interactions.js';
import {
  getLocalSpringWaterInteractionForRuntime,
  isLocalSpringWaterInteractionTarget,
} from './item-spring-water.js';
import {
  getLocalBookshelfInteractionForRuntime,
  isLocalBookshelfInteractionTarget,
} from './item-bookshelf.js';
import { getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isNativeAltar, isSpentAltar, strikeWorldActorAltar } from './world-actor-altars.js';
import { isNativeSpringWater } from './world-actor-spring-water.js';

const localAdapters = new WeakMap();

/**
 * Local-only bridges. Domain callers supply their own actor-aware effect resolvers;
 * returning old item methods here retains their receiver, not remote-owner support.
 */
function createLocalInteractionAdapters(runtime) {
  let interactionIntentOnly = false;
  const world = {
    getGrid: () => runtime.state.world.地牢,
    getSize: () => runtime.state.world.地牢大小,
    getFloor: () => runtime.state.world.当前层数,
    getDoors: () => runtime.state.world.门实例列表,
    getRooms: () => runtime.state.world.房间列表,
  };
  const display = {
    getNotify: () => runtime.rules.notifications.显示通知,
    getRender: () => runtime.rules.renderer.绘制,
    getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
  };
  const inventory = {
    getCollect: () => runtime.rules.inventory.尝试收集物品,
    getDestroy: () => runtime.rules.inventory.处理销毁物品,
  };
  const objects = {
    getCollect: inventory.getCollect,
    getTryInteract: (actor, item) => {
      if (runtime.players instanceof ActorDirectory && isLocalSpringWaterInteractionTarget(item)) {
        const method = getLocalSpringWaterInteractionForRuntime(runtime, actor, item);
        return function (...args) {
          const native = isNativeSpringWater(runtime, item),
            data = native ? item.自定义数据 : null,
            before = native ? Map.prototype.get.call(data, '已使用') : null;
          const used = Reflect.apply(method, item, args);
          interactionIntentOnly =
            used !== true || !native || Map.prototype.get.call(data, '已使用') === before;
          // Check this managed source before even reading a possibly replaced method.
          return true;
        };
      }
      const interact = item?.尝试互动;
      if (isLocalSpecialObjectInteractionTarget(runtime, item))
        return getLocalSpecialObjectInteractionForRuntime(runtime, actor, item);
      if (isLocalAltarInteractionTarget(runtime, item)) {
        const method = getLocalAltarInteractionForRuntime(runtime, actor, item);
        if (runtime.players instanceof ActorDirectory && isNativeAltar(runtime, item))
          return function (...args) {
            if (isSpentAltar(item)) return false;
            const data = item.自定义数据,
              activated = data.get('已激活'),
              claimed = data.get('奖励已领取'),
              progress = data.get('当前承受伤害');
            Reflect.apply(method, item, args);
            interactionIntentOnly =
              data.get('已激活') === activated &&
              data.get('奖励已领取') === claimed &&
              data.get('当前承受伤害') === progress;
            // A consent/hint consumes F but is not yet a successful paid interaction.
            return true;
          };
        return method;
      }
      if (isLocalSpringWaterInteractionTarget(item)) {
        return getLocalSpringWaterInteractionForRuntime(runtime, actor, item);
      }
      if (isLocalBookshelfInteractionTarget(item))
        return getLocalBookshelfInteractionForRuntime(runtime, actor, item);
      if (isLocalSignInteractionTarget(item)) return getLocalSignInteractionForRuntime(runtime, actor, item);
      if (isLocalCheckpointInteractionTarget(item))
        return getLocalCheckpointInteractionForRuntime(runtime, actor, item);
      if (isLocalWishingWellInteractionTarget(item))
        return getLocalWishingWellInteractionForRuntime(runtime, actor, item);
      if (isLocalFenceInteractionTarget(runtime, item))
        return getLocalFenceInteractionForRuntime(runtime, actor, item);
      if (isLocalShrineInteractionTarget(item))
        return getLocalShrineInteractionForRuntime(runtime, actor, item);
      if (isLocalCleansingStoneInteractionTarget(item))
        return getLocalCleansingStoneInteractionForRuntime(runtime, actor, item);
      if (isLocalThornBushInteractionTarget(item))
        return getLocalThornBushInteractionForRuntime(runtime, actor, item);
      if (
        !isLocalPlacedObstacleInteractionTarget(item) &&
        !isLocalObsidianInteractionTarget(item) &&
        !isLocalColorSwitchInteractionTarget(runtime, item)
      )
        return interact;
      return (...args) => Reflect.apply(interact, item, [actor, ...args]);
    },
    getUseItem: (_actor, item) => item.使用,
    isActorInteractionTarget: (_actor, item) => isActorInteractionTarget(item),
    isActorPlantInteractionTarget: (_actor, item) => isLocalPlantInteractionTarget(item),
    isConversationOpen: () => runtime.state.game.NPC互动中,
    setConversationOpen: (_actor, value) => {
      runtime.state.game.NPC互动中 = value;
    },
    getLighting: () => runtime.rules.lighting.更新光源地图,
    getRender: display.getRender,
  };
  const getSpendEnergy = () => runtime.rules.energy.扣除能量;
  const getEmit = (actor) => {
    const emit = getLocalGameEventForRuntime(runtime, actor);
    return (...args) => {
      if (interactionIntentOnly && args[0] === '玩家互动成功') return;
      return emit.call(void 0, ...args);
    };
  };
  return {
    world,
    reset: () => {
      interactionIntentOnly = false;
    },
    effects: {
      search: {
        getTrapType: () => runtime.types.陷阱基类,
        getInvisibleTrapType: () => runtime.types.隐形毒气陷阱,
        getSpendEnergy,
        getNotify: display.getNotify,
      },
      terrain: {
        getWaterType: () => runtime.data.环境类型.水,
        getGrassType: () => runtime.data.环境类型.草地,
        getSpendEnergy,
        getRandom: () => runtime.state.game.prng,
        getSeedTypes: () => [
          runtime.types.荆棘种子,
          runtime.types.护卫种子,
          runtime.types.远射种子,
          runtime.types.吸能种子,
        ],
        getCollect: inventory.getCollect,
        getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
        getLanding: (actor) => selectActorLanding(runtime, actor),
        getCamera: () => runtime.rules.camera.更新视口,
        getNotify: display.getNotify,
      },
      current: objects,
      adjacent: {
        ...objects,
        ...display,
        getDestroy: inventory.getDestroy,
        getEmit,
        getAltarType: () => runtime.types.祭坛类,
        strikeAltar:
          runtime.players instanceof ActorDirectory
            ? (actor, item) => {
                if (!isNativeAltar(runtime, item)) return undefined;
                return !isSpentAltar(item) && strikeWorldActorAltar(runtime, actor, item).used;
              }
            : undefined,
        getAltarAttack: (actor, item) =>
          isLocalAltarInteractionTarget(runtime, item)
            ? getLocalAltarAttackForRuntime(runtime, actor, item)
            : item.当被攻击,
        getLockedDoorType: () => runtime.data.单元格类型.上锁的门,
        getDoorType: () => runtime.data.单元格类型.门,
        getCanInteract: (actor, item) =>
          isLocalKeyInteractionTarget(runtime, item)
            ? getLocalKeyInteractionForRuntime(runtime, actor, item)
            : item.可交互目标,
        getUnlockDoor: (actor, item) =>
          isLocalDoorUnlockTarget(runtime, item)
            ? getLocalDoorUnlockForRuntime(runtime, actor, item)
            : item.尝试解锁,
        getLineCheck: () => runtime.rules.pathfinding.快速直线检查,
      },
      combat: {
        getChargedWandType: () => runtime.types.充能魔杖,
        getCoinPistolType: () => runtime.types.金币手枪,
        getPetType: () => runtime.types.宠物,
        getTargets: (actor) => getLocalPlayerTargetQuery(runtime, actor),
        getBurst: () => runtime.rules.equipment.执行连发攻击,
        getWeaponUse: (actor, item) => getLocalPlayerItemUse(runtime, actor, item),
        getPetAttack: (_actor, item) => item.当玩家攻击,
      },
      completion: { ...display, getEmit },
    },
  };
}

export function assertLocalPlayerActor(runtime, actor) {
  if (actor == null) throw new TypeError('Player interaction requires an explicit actor');
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Player interaction only has the existing local-player capability');
  }
  return actor;
}

export function runLocalInteractionForRuntime(runtime, actor) {
  const localActor = assertLocalPlayerActor(runtime, actor);
  if (!localAdapters.has(runtime)) localAdapters.set(runtime, createLocalInteractionAdapters(runtime));
  const { world, effects, reset } = localAdapters.get(runtime);
  reset();
  return interactActor(localActor, world, effects);
}

/** Legacy callers still resolve the runtime-local actor at this compatibility boundary. */
export function runLocalInteraction(runtime) {
  return runLocalInteractionForRuntime(runtime, getLocalActor(runtime));
}
