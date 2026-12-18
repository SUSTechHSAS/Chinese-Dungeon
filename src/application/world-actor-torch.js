import { equipPlayerItem, unequipPlayerItem } from '../features/inventory/equipment-state.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { advanceItemCountdown } from '../features/items/lifecycle.js';
import { thawPotions } from '../features/weather/effects.js';
import { getFireLifecycleWorldPorts } from './fire-lifecycle.js';
import { runActorInventoryOperation } from './player-items.js';
import { createTorchWorldEffects, discardTorchWorldEffect } from './world-actor-fire-effects.js';
import { placeItemInCell } from '../features/world/item-placement.js';
import { createExplorationPlacementPorts } from './world-actor-exploration-placement.js';
import { igniteSmokeNetworkForProjectile } from './smoke-ignition.js';
import { removeExplorationTimer } from './world-actor-exploration-lifetime.js';

export function createWorldActorTorchPorts(record) {
  const { runtime, actor, item, domains } = record;
  const base = getFireLifecycleWorldPorts(runtime);
  const noop = () => record.check();
  const guard =
    (fn) =>
    (...args) =>
      record.call(fn, undefined, args);
  const placement = createExplorationPlacementPorts(record);
  let projectile;
  const effects = () => {
    record.check();
    projectile ??= createTorchWorldEffects(runtime, actor);
    return projectile;
  };
  const world = Object.create(base.world);
  Object.defineProperties(world, {
    dungeon: { get: () => (record.check(), record.world.地牢) },
    weather: { get: () => (record.check(), record.world.当前天气效果) },
    timers: {
      get: () => (record.check(), record.world.所有计时器),
      set: (value) => {
        record.check();
        record.world.所有计时器 = value;
      },
    },
  });
  world.getRandom = guard(base.world.getRandom);
  world.createFireItem = guard((configuration) => effects().createFire(configuration));
  world.placeItem = guard((source, x, y) => {
    const placed = placeItemInCell(placement, source, x, y, runtime.data.单元格类型.物品);
    if (!placed) discardTorchWorldEffect(effects(), source);
    return placed;
  });
  world.triggerBomb = guard((bomb) => {
    if (!bomb.能否拾起) effects().bind(bomb);
    return bomb.触发爆炸();
  });
  world.igniteSmokeNetwork = guard((smoke) => igniteSmokeNetworkForProjectile(runtime, smoke, effects()));
  world.addLog = noop;
  world.draw = guard(base.world.draw);
  return {
    ...base,
    world,
    removeTorchTimer: () => {
      record.check();
      removeExplorationTimer(record);
    },
    actor: {
      assertActor: (selected) => {
        record.check();
        if (selected !== actor) throw new TypeError('Torch belongs to another actor');
      },
      equipment: {
        getActive: guard(() => getActiveEquipment(actor)),
        getEquip: guard(() => item.装备),
        equip: guard((_selected, torch) => equipPlayerItem(actor, torch)),
        unequip: guard((_selected, torch) => unequipPlayerItem(actor, torch)),
        refresh: noop,
      },
      inventory: {
        has: guard((_selected, id) => actor.inventory.has(id)),
        destroy: guard((_selected, id, direct) =>
          runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct),
        ),
        refresh: noop,
        thawPotions: guard(() =>
          thawPotions(actor, {
            types: { getPotion: () => runtime.types.药水类 },
            notifications: { getAddLog: () => noop },
            inventory: { getUpdateDisplay: () => noop },
          }),
        ),
      },
      itemLifecycle: { updateCountdown: guard(() => advanceItemCountdown(actor, item, domains.inventory)) },
      notify: noop,
    },
  };
}
