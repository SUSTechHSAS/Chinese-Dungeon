import { isPositionAvailable } from '../features/world/item-placement.js';
import {
  activateMovementEquipment,
  dropMovementItem,
  useMovementPortal,
} from '../features/player/actor-movement-effects.js';
import { runActorInventoryOperation } from './player-items.js';
import { getWorldGameEventForRuntime } from './game-events.js';
import { withSwitchActionActor } from './switch-action-context.js';
import { beginWorldActorWarpGate } from './world-actor-warp-gate.js';
import { sweepWorldExplorationItems } from './world-actor-exploration.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';

class MissingWorldMovementType {}

/** Actor/floor-bound ports for the original movement, box, portal and curse kernels. */
export function createWorldActorMovementEffects(runtime, actor, isCurrent, canMove, land) {
  let footsteps = 0;
  const world = runtime.state.world,
    dungeon = world.地牢,
    size = world.地牢大小,
    floor = world.当前层数,
    roomMap = world.房间地图,
    tags = runtime.data.单元格类型 ?? {},
    colors = runtime.data.颜色表 ?? [],
    sourceTypes = runtime.types,
    rules = runtime.rules;
  const expired = new TypeError('Native movement effect outlived its actor or floor');
  const current = () =>
    isCurrent() &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.地牢大小 === size &&
    world.当前层数 === floor &&
    world.房间地图 === roomMap &&
    runtime.types === sourceTypes &&
    runtime.rules === rules;
  const check = () => {
    if (!current()) throw expired;
  };
  const checked =
    (callback) =>
    (...args) => {
      check();
      const value = Reflect.apply(callback, undefined, args);
      check();
      return value;
    };
  const selected = (value) => {
    if (value !== actor) throw expired;
    check();
  };
  const terrain = { dungeon, size, floor, roomMap, cellTypes: tags, colors };
  const types = {};
  for (const [name, native] of [
    ['box', '推箱子箱子'],
    ['pressureSwitch', '压感开关'],
    ['boxGoal', '推箱子目标'],
    ['portal', '折跃门'],
    ['treasureRing', '寻宝戒指'],
  ])
    types[name] = typeof sourceTypes[native] === 'function' ? sourceTypes[native] : MissingWorldMovementType;
  const placement = {
    world: { dungeonSize: size, dungeon },
    cellTypes: { room: tags.房间, corridor: tags.走廊, door: tags.门 },
    isPhysicalActor: (body) => isWorldActorPresent(runtime, body),
    isPhysicalPet: (pet, body) => isWorldActorPetPresent(runtime, body, pet),
  };
  const positionAvailable = checked(
    (x, y, considerPlayer, ignoreMonsters) =>
      isPositionAvailable(actor, placement, x, y, considerPlayer, ignoreMonsters) &&
      !runtime.players
        .list()
        .some(
          (body) =>
            body !== actor &&
            ((isWorldActorPresent(runtime, body) && body.position.x === x && body.position.y === y) ||
              body.activePets.some(
                (pet) => isWorldActorPetPresent(runtime, body, pet) && pet.x === x && pet.y === y,
              )),
        ),
  );
  const effects = {
    getCanMove: (value) => {
      selected(value);
      return canMove;
    },
    getPositionAvailable: (value) => (selected(value), positionAvailable),
    getMoveDirection: (value) => (selected(value), checked(rules.geometry.getMoveDirection)),
    // advanceMovement writes the next position before calling land. The caller accepts exactly
    // that expected edge before validating its new position and running native landing once.
    getLanding: (value) => {
      if (value !== actor) throw expired;
      return land;
    },
    getTriggerPressureSwitch: (value, item) => {
      selected(value);
      const method = item.触发;
      return function (...args) {
        check();
        const value = withSwitchActionActor(runtime, actor, () => Reflect.apply(method, item, args));
        check();
        return value;
      };
    },
    getCheckBoxPuzzle: (value) => (selected(value), checked(rules.sokoban.检查推箱子解谜完成)),
    getConsumeScroll: (value, scroll) => {
      selected(value);
      const method = scroll.消耗能量;
      return function (...args) {
        check();
        const value = Reflect.apply(method, scroll, args);
        check();
        return value;
      };
    },
    getGameEvent: (value) => (selected(value), getWorldGameEventForRuntime(runtime, actor, current)),
    // The host has no sound output. The accepted intent reports the actual native step count;
    // its owning client plays the original sound, without replay on a duplicate ACK.
    playMovementSound(value) {
      selected(value);
      footsteps++;
    },
    getUsePortal: (value, portal) => (
      selected(value),
      checked(() => beginWorldActorWarpGate(runtime, actor, portal))
    ),
    getActivateTreasure: (value, item) => {
      selected(value);
      const method = item.尝试生成折跃门;
      return function (...args) {
        check();
        const value = Reflect.apply(method, item, args);
        check();
        return value;
      };
    },
    getRandom: (value) => (selected(value), checked(runtime.state.game.prng)),
    getDropItem: (value) => (
      selected(value),
      checked((id) => runActorInventoryOperation(runtime, actor, 'dropItem', id))
    ),
    getItemName: (value, item) => (selected(value), item.获取名称),
    getNotify: (value) => (
      selected(value),
      checked((message, type) =>
        runtime.events?.emit?.('actor:notification', { id: actor.id, message, type }),
      )
    ),
  };
  return {
    terrain,
    types,
    effects,
    expired,
    current,
    get footsteps() {
      return footsteps;
    },
    usePortal: () => useMovementPortal(actor, terrain, types, effects),
    activateEquipment() {
      check();
      sweepWorldExplorationItems(runtime, actor);
      check();
      return activateMovementEquipment(actor, terrain, types, effects);
    },
    dropItem: () => dropMovementItem(actor, effects),
  };
}
