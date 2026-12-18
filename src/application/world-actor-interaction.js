import { interactActor } from '../features/player/actor-interaction.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import { triggerGameEvent } from '../features/game/event-dispatch.js';
import { getItemOwner } from '../features/items/ownership.js';
import { isWorldActor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { selectActorLanding } from './player-landing-selector.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';
import { attackWithActorWeapons } from './world-actor-items.js';
import { unlockWorldActorRoom, isWorldDoorInteractionBusy } from './world-actor-door-interaction.js';
import {
  nativeObsidianKind,
  interactWorldActorObsidian,
  isWorldObsidianBusy,
} from './world-actor-obsidian.js';
import { getNativeSeedPlant } from './world-actor-seed-plants.js';
import { reclaimActorSeedPlant } from './world-actor-seeds.js';
import { useWorldActorPet } from './world-actor-pet-interactions.js';
import { markLocalIlluminationStale } from './lighting.js';

const active = new WeakSet();
const actorFields = [
  'attributes',
  'position',
  'inventory',
  'equipment',
  'activePets',
  'petStatuses',
  'statuses',
  'activeScrolls',
];
export const isWorldActorInteractionBusy = (runtime) => active.has(runtime);

/** The original F orchestration, with real actor capabilities instead of local/observer callbacks.
 * Transport may choose only F; sources, keys, targets, payments and river candidates stay Host-owned.
 */
export function interactWorldActor(
  runtime,
  actor,
  { interactItem = () => null, isNpc = () => false, processTurn } = {},
) {
  if (
    !isWorldActor(runtime, actor) ||
    runtime.disposed ||
    runtime.state.network?.联机模式 ||
    active.has(runtime) ||
    isWorldDoorInteractionBusy(runtime) ||
    isWorldObsidianBusy(runtime) ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 !== 0
  )
    return { used: false, code: 'BUSY' };
  const state = runtime.state,
    world = state.world,
    dungeon = world.地牢,
    floor = world.当前层数,
    directory = runtime.players,
    types = runtime.types,
    prng = state.game.prng,
    origin = { ...actor.position },
    originalCell = dungeon[origin.y]?.[origin.x],
    expired = new TypeError('Native interaction graph changed');
  if (!originalCell) return { used: false, code: 'INVALID_ACTOR' };
  let roots = actorFields.map((key) => actor[key]),
    used = false,
    claimed = false,
    intentOnly = false,
    conversation = false,
    result = null;
  const baseCurrent = () =>
    !runtime.disposed &&
    runtime.state === state &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    runtime.players === directory &&
    runtime.types === types &&
    state.game.prng === prng &&
    isWorldActor(runtime, actor) &&
    !state.network?.联机模式;
  const check = () => {
    if (!baseCurrent() || !actorFields.every((key, index) => actor[key] === roots[index])) throw expired;
  };
  const adoptNativeRoots = () => {
    if (!baseCurrent()) throw expired;
    roots = actorFields.map((key) => actor[key]);
  };
  const run = (callback, adopt = false) => {
    check();
    const value = callback();
    if (adopt) adoptNativeRoots();
    check();
    return value;
  };
  const notice = (message, level = '信息') =>
    run(() => runtime.events?.emit?.('actor:notification', { id: actor.id, message, level }));
  const emit = (name, position) =>
    run(() => {
      if (name === '玩家互动成功') {
        used = true;
        if (intentOnly) return;
      }
      triggerGameEvent(name, position, {
        world: {
          timers: world.所有计时器,
          getSwitchState: (family) => (family === 'redBlue' ? world.红蓝开关状态 : world.绿紫开关状态),
          setSwitchState: (family, value) => {
            if (family === 'redBlue') world.红蓝开关状态 = value;
            else world.绿紫开关状态 = value;
          },
        },
        types: { detector: types.侦测器 },
        notifications: { addLog: (message, level) => notice(message, level) },
      });
    });
  const sourceCell = (item) => {
    check();
    if (originalCell.关联物品 === item) return { cell: originalCell, ...origin };
    for (const [dx, dy] of [
      [0, 0],
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]) {
      const x = actor.position.x + dx,
        y = actor.position.y + dy,
        cell = dungeon[y]?.[x];
      if (cell?.关联物品 === item) return { cell, x, y };
    }
    return null;
  };
  const itemResults = new Map();
  const invokeItem = (item) => {
    if (itemResults.has(item)) return itemResults.get(item);
    check();
    let value = null;
    if (
      item instanceof types.宠物 &&
      actor.activePets.includes(item) &&
      item.是否已放置 &&
      item.层数 === floor &&
      item.x === actor.position.x &&
      item.y === actor.position.y
    )
      value = useWorldActorPet(runtime, actor, item);
    else if (sourceCell(item)) {
      if (nativeObsidianKind(runtime, item) && item.能否拾起 === false)
        value = interactWorldActorObsidian(runtime, actor, item, { processTurn });
      else if (
        getNativeSeedPlant(runtime, item) &&
        dungeon[actor.position.y]?.[actor.position.x]?.关联物品 === item
      )
        value = reclaimActorSeedPlant(runtime, actor, item);
      else value = interactItem(item);
    }
    if (value !== null && value !== undefined) {
      result = typeof value === 'boolean' ? { used: value } : value;
      claimed = true;
      intentOnly = result.used !== true || Boolean(result.interaction || result.queued || result.inProgress);
      // These selected native source ports already prove authorized rebuild/arrival receipts.
      // No unknown item method can replace an actor root or authorize this adoption.
      if (result.used === true) adoptNativeRoots();
      itemResults.set(item, true);
    } else itemResults.set(item, false);
    check();
    return itemResults.get(item);
  };
  const collect = (item, direct) =>
    run(() => {
      if (
        !item ||
        !(item instanceof types.物品) ||
        !item.能否拾起 ||
        // An authored dialogue NPC can be placed out of the bag. F must
        // invoke that source before automatic collection erases its anchor.
        (Object.getPrototypeOf(item) === types.自定义NPC?.prototype &&
          (item.是否被丢弃 === true ||
            directory.list().some((body) => body.inventory.get(item.唯一标识) === item)) &&
          isNpc(item)) ||
        // Portal collection already starts a teleport and returns false. Let the explicit
        // interaction below own the single request and its result.
        Object.getPrototypeOf(item) === types.传送门?.prototype ||
        (getItemOwner(item) && getItemOwner(item) !== actor) ||
        types[item.constructor.name]?.prototype !== Object.getPrototypeOf(item)
      )
        return false;
      return runActorInventoryOperation(runtime, actor, 'collectItem', item, direct) === true;
    });
  const spend = (amount) =>
    run(() =>
      spendEnergy(actor, amount, false, {
        getInfiniteEnergy: () =>
          (actor.attributes.开发者模式 === true && actor.attributes.调试无限能量 === true) ||
          state.editor.调试无限能量,
        getInitialEnergy: () => state.game.自定义全局设置.初始能量值,
        getRefreshEquipment: () => () => {},
        getNotify: () => () => {},
      }),
    );
  const render = () =>
    run(() => {
      markLocalIlluminationStale(runtime);
      runtime.rules.renderer.绘制.call(void 0);
    });
  const objects = {
    getCollect: () => collect,
    getTryInteract: (_selected, item) => () => invokeItem(item),
    getUseItem: (_selected, item) => () => invokeItem(item),
    isActorInteractionTarget: () => true,
    isActorPlantInteractionTarget: () => true,
    isNpcInteractionAllowed: (_selected, item) => isNpc(item),
    isConversationOpen: () => conversation,
    setConversationOpen: (_selected, value) => {
      conversation = value;
    },
    getLighting: () => () => markLocalIlluminationStale(runtime),
    getRender: () => render,
  };
  const navigation = getWorldActorNavigation(runtime, actor);
  active.add(runtime);
  try {
    interactActor(
      actor,
      {
        getGrid: () => dungeon,
        getSize: () => world.地牢大小,
        getFloor: () => floor,
        getDoors: () => world.门实例列表,
        getRooms: () => world.房间列表,
      },
      {
        search: {
          getTrapType: () => types.陷阱基类,
          getInvisibleTrapType: () => types.隐形毒气陷阱,
          getSpendEnergy: () => spend,
          getNotify: () => notice,
        },
        terrain: {
          getWaterType: () => runtime.data.环境类型.水,
          getGrassType: () => runtime.data.环境类型.草地,
          getSpendEnergy: () => spend,
          getRandom: () => () => run(() => prng()),
          getSeedTypes: () => [types.荆棘种子, types.护卫种子, types.远射种子, types.吸能种子],
          getCollect: () => collect,
          getInitialEnergy: () => state.game.自定义全局设置.初始能量值,
          canRiverLand: (_selected, x, y) =>
            run(() => {
              const cell = dungeon[y]?.[x],
                cellTypes = runtime.data.单元格类型;
              // A zero-length line does not inspect the destination background. Admit the
              // original placement backgrounds explicitly, then protect all live bodies/pets.
              return (
                !!cell &&
                [cellTypes.房间, cellTypes.走廊, cellTypes.门].includes(cell.背景类型) &&
                !cell.关联物品?.阻碍怪物 &&
                !cell.关联怪物 &&
                !directory
                  .list()
                  .some(
                    (other) =>
                      (other !== actor && other.position.x === x && other.position.y === y) ||
                      other.activePets.some(
                        (pet) => pet.是否已放置 && pet.层数 === floor && pet.x === x && pet.y === y,
                      ),
                  ) &&
                navigation.canMove(x, y, x, y, false)
              );
            }),
          getLanding:
            () =>
            (...args) =>
              run(() => selectActorLanding(runtime, actor)(...args), true),
          getCamera: () => () => {},
          getNotify: () => notice,
        },
        current: objects,
        adjacent: {
          ...objects,
          getAltarType: () => types.祭坛类,
          strikeAltar: (_selected, item) => invokeItem(item),
          getAltarAttack: () => () => false,
          getLockedDoorType: () => runtime.data.单元格类型.上锁的门,
          getDoorType: () => runtime.data.单元格类型.门,
          unlockRoom: (_selected, cell) => {
            const unlocked = run(() => unlockWorldActorRoom(runtime, actor, cell));
            if (unlocked.used) {
              emit('玩家解锁门', unlocked.position);
              result = unlocked;
            }
            return unlocked.used;
          },
          getCanInteract: () => () => false,
          getUnlockDoor: () => () => false,
          getLineCheck:
            () =>
            (...args) =>
              run(() => navigation.quickLine(...args)),
          getNotify: () => notice,
          getRefreshEquipment: () => () => {},
        },
        combat: {
          attack: () => {
            const attacked = run(() => attackWithActorWeapons(runtime, actor));
            if (attacked?.attacked) result = { ...attacked, used: true };
            return attacked?.attacked === true;
          },
        },
        completion: {
          getEmit: () => emit,
          getNotify: () => notice,
          getRefreshEquipment: () => () => {},
          getRender: () => render,
        },
      },
    );
    check();
    return result ?? { used: used || claimed, ...(used || claimed ? {} : { code: 'NO_NATIVE_INTERACTION' }) };
  } catch (error) {
    if (error !== expired) throw error;
    return { used: false, code: 'STALE_EXECUTION' };
  } finally {
    active.delete(runtime);
    markLocalIlluminationStale(runtime);
  }
}
