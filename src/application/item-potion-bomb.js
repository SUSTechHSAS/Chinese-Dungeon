import { isPlayerContext } from '../features/player/context.js';
import { applyAcidPotion } from '../features/items/acid-potion.js';
import {
  triggerPotionBomb,
  getConnectedPotionWater,
  removePotionBomb,
} from '../features/items/potion-bomb.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { resolvePotionContext } from './potion-context.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, playerBodies } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { getWorldActorProjectileContext } from './world-actor-projectiles.js';
import { applyWorldActorProjectilePotion } from './world-actor-potion-projectile.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';
import { withMultiplayerPresentationBatch } from './presentation-batch.js';
import { withInventoryBombExecution } from './world-actor-bombs.js';

const adapters = new WeakMap();
const projectileAdapters = new WeakMap();

function createWorldPorts(runtime, projectile = null) {
  const world = {};
  Object.defineProperties(world, {
    dungeonSize: { get: () => (projectile?.check(), runtime.state.world.地牢大小) },
    floor: { get: () => runtime.state.world.当前层数 },
    dungeon: {
      get: () => (projectile?.check(), runtime.state.world.地牢),
      set: (value) => {
        projectile?.check();
        runtime.state.world.地牢 = value;
      },
    },
    timers: {
      get: () => (projectile?.check(), runtime.state.world.所有计时器),
      set: (value) => {
        projectile?.check();
        runtime.state.world.所有计时器 = value;
      },
    },
    getCell: { value: (x, y) => (projectile?.check(), runtime.state.world.地牢[y]?.[x]) },
  });

  const environments = {};
  for (const [name, key] of [
    ['water', '水'],
    ['bloodWater', '血水'],
    ['potionWater', '药水水域'],
  ])
    Object.defineProperty(environments, name, { get: () => runtime.data.环境类型[key] });

  const cellTypes = {};
  Object.defineProperty(cellTypes, 'item', { get: () => runtime.data.单元格类型.物品 });
  return { world, data: { environments, cellTypes } };
}

function removePotionBombFromRuntime(runtime, bomb, worldPorts) {
  return removePotionBomb(bomb, {
    ...worldPorts,
    effects: { render: () => runtime.rules.renderer.绘制.call(void 0) },
  });
}

function createPorts(runtime, projectile = null) {
  const actor = projectile?.actor ?? getLocalActor(runtime);
  const assertActor = (selectedActor) => {
    projectile?.check();
    if (!isPlayerContext(selectedActor) || selectedActor !== actor)
      throw new TypeError('Potion bombs only support this runtime local actor');
  };
  const assertParticipant = (selected) => {
    projectile?.check();
    if (!projectile) return assertActor(selected);
    if (selected !== getLocalActor(runtime) && !isWorldActor(runtime, selected))
      throw new TypeError('Potion bomb requires a current player body');
  };
  const { world, data } = createWorldPorts(runtime, projectile);

  const types = {};
  for (const [name, key] of [
    ['healingPotion', '治疗药水'],
    ['acidPotion', '硫酸药水'],
    ['ragePotion', '狂暴药水'],
    ['invisibilityPotion', '隐身药水'],
    ['fireResistancePotion', '抗火药水'],
    ['poisonPotion', '中毒药水'],
    ['freezePotion', '冰冻药水'],
    ['blindnessPotion', '失明药水'],
    ['chemicalSuit', '防化服'],
    ['cell', '单元格'],
  ])
    Object.defineProperty(types, name, { get: () => runtime.types[key] });

  const effects = {
    assertActor,
    getActiveEquipment(selectedActor) {
      assertParticipant(selectedActor);
      return getActiveEquipment(selectedActor);
    },
    destroyEquipment(selectedActor, id) {
      assertParticipant(selectedActor);
      if (projectile) return runActorInventoryOperation(runtime, selectedActor, 'destroyItem', id, true);
      runtime.rules.inventory.处理销毁物品.call(void 0, id, true);
    },
    notify(selectedActor, ...args) {
      assertParticipant(selectedActor);
      if (isWorldActor(runtime, selectedActor)) return;
      runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    updateEquipmentDisplay(selectedActor) {
      assertParticipant(selectedActor);
      if (isWorldActor(runtime, selectedActor)) return;
      runtime.rules.equipment.更新装备显示.call(void 0);
    },
    isSuitIndestructible(selectedActor, suit) {
      assertParticipant(selectedActor);
      return suit.自定义数据.get('不可破坏');
    },
    decrementSuitDurability(selectedActor, suit) {
      assertParticipant(selectedActor);
      const durability = suit.自定义数据.get('耐久') - 1;
      suit.自定义数据.set('耐久', durability);
      return durability;
    },
    updatePetManagement(selectedActor, pet) {
      assertParticipant(selectedActor);
      if (isWorldActor(runtime, selectedActor)) return;
      pet.更新宠物管理窗口();
    },
    addLog(selectedActor, ...args) {
      assertParticipant(selectedActor);
      if (isWorldActor(runtime, selectedActor)) return;
      runtime.rules.notifications.添加日志.call(void 0, ...args);
    },
    planCellEffect(selectedActor, ...args) {
      assertActor(selectedActor);
      runtime.rules.effects.计划显示格子特效.call(void 0, ...args);
    },
    applyPotion(selectedActor, potion, entity, strength, duration) {
      assertActor(selectedActor);
      if (projectile)
        return applyWorldActorProjectilePotion(runtime, projectile, potion, entity, strength, duration);
      if (potion instanceof runtime.types.硫酸药水) {
        return applyAcidPotion(
          potion,
          entity,
          strength,
          duration,
          resolvePotionContext(runtime, potion, selectedActor),
        );
      }
      const apply = potion.对实体生效;
      return Reflect.apply(apply, potion, [
        entity === selectedActor ? selectedActor.position : entity,
        strength,
        duration,
        selectedActor,
      ]);
    },
    removeBomb(bomb) {
      return removePotionBombFromRuntime(runtime, bomb, { world, data });
    },
  };
  if (projectile)
    Object.assign(effects, {
      getParticipants: () => playerBodies(runtime),
      canAffectMonster: (monster) => isWorldWeaponTarget(runtime, monster),
      isPotionType: (Type) =>
        typeof Type === 'function' &&
        (Type === runtime.types.药水类 || Type.prototype instanceof runtime.types.药水类),
    });

  return {
    world,
    data,
    types,
    registry: {
      get constructors() {
        return runtime.registry.constructors;
      },
    },
    effects,
  };
}

function getPorts(runtime) {
  if (!adapters.has(runtime)) adapters.set(runtime, createPorts(runtime));
  return adapters.get(runtime);
}

function localActor(runtime, selectedActor) {
  const actor = selectedActor ?? getLocalActor(runtime);
  if (!isPlayerContext(actor) || actor !== getLocalActor(runtime))
    throw new TypeError('Potion bombs only support this runtime local actor');
  return actor;
}

export function triggerPotionBombForRuntime(runtime, bomb, actor = null) {
  return withInventoryBombExecution(runtime, bomb, () => {
    const projectile = getWorldActorProjectileContext(runtime, bomb);
    if (projectile) {
      if (actor !== null && actor !== projectile.actor)
        throw new TypeError('Potion bomb actor differs from its shooter');
      if (!projectile.current()) return;
      if (!projectileAdapters.has(projectile))
        projectileAdapters.set(projectile, createPorts(runtime, projectile));
      return withMultiplayerPresentationBatch(runtime, () =>
        triggerPotionBomb(projectile.actor, bomb, projectileAdapters.get(projectile)),
      );
    }
    const selectedActor = localActor(runtime, actor);
    return triggerPotionBomb(selectedActor, bomb, getPorts(runtime));
  });
}

export function getConnectedPotionWaterForRuntime(runtime, startX, startY, processed, bomb) {
  return (
    withInventoryBombExecution(runtime, bomb, () => {
      const projectile = getWorldActorProjectileContext(runtime, bomb);
      if (projectile && !projectile.current()) return [];
      return getConnectedPotionWater(startX, startY, processed, createWorldPorts(runtime, projectile));
    }) ?? []
  );
}

export function removePotionBombForRuntime(runtime, bomb) {
  return withInventoryBombExecution(runtime, bomb, () => {
    const projectile = getWorldActorProjectileContext(runtime, bomb);
    if (projectile && !projectile.current()) return;
    return removePotionBombFromRuntime(runtime, bomb, createWorldPorts(runtime, projectile));
  });
}
