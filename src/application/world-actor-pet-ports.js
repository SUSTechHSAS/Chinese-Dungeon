import { getWorldActorNavigation, isWorldWeaponTarget } from './world-actor-targeting.js';
import { runActorInventoryOperation } from './player-items.js';
import { getLocalPlayerItemUse } from './player-item-use.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { invokeWorldActorMonsterDamage } from './monster-damage-credit.js';
import { findMazeDungeonPlacement } from '../features/world/maze-dungeon-placement.js';
import { deductInventoryGold } from '../features/inventory/currency.js';
import { unequipPlayerItem } from '../features/inventory/equipment-state.js';
import { landPet } from '../features/pets/landing.js';
import { getItemOwner } from '../features/items/ownership.js';
import { runtimeDateNow } from './runtime-clock.js';
import { withItemWorkflowCheck } from '../features/items/workflow-scope.js';
import { findPetDetourPath } from '../features/pets/navigation-detour.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';
import { getItemPlacementPorts } from './item-placement.js';
import { isPositionAvailable } from '../features/world/item-placement.js';

const noop = () => {};

function readers(record, source, entries) {
  const result = {};
  for (const [key, name] of entries)
    Object.defineProperty(result, key, {
      enumerable: true,
      get() {
        record.check();
        const value = source()[name];
        record.check();
        return value;
      },
    });
  return result;
}

function available(runtime, actor, pet, record, x, y, _player = false, ignoreItems = false) {
  record.check();
  const world = runtime.state.world,
    row = world.地牢[y],
    cell = row?.[x];
  if (
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    !cell ||
    x < 0 ||
    y < 0 ||
    x >= world.地牢大小 ||
    y >= world.地牢大小
  )
    return false;
  if (
    runtime.players
      .list()
      .some(
        (body) =>
          isWorldActorPresent(runtime, body) &&
          ((body.position.x === x && body.position.y === y) ||
            body.activePets.some(
              (other) =>
                other !== pet &&
                isWorldActorPetPresent(runtime, body, other) &&
                other.x === x &&
                other.y === y,
            )),
      )
  )
    return false;
  // Native placement must use this real source actor, not the observer/generic wrapper's
  // second unfiltered pet check. Local compatibility keeps its original callback boundary.
  const result =
    runtime.players.localIsObserver === true
      ? isPositionAvailable(
          actor,
          {
            ...getItemPlacementPorts(runtime),
            isPhysicalPet: (other) => other !== pet && isWorldActorPetPresent(runtime, actor, other),
          },
          x,
          y,
          false,
          ignoreItems,
        )
      : runtime.rules.placement.位置是否可用(x, y, false, ignoreItems);
  record.check();
  return result && world.地牢[y] === row && row[x] === cell;
}

function findPlacement(runtime, actor, pet, record, x, y) {
  const world = runtime.state.world;
  return findMazeDungeonPlacement(
    {
      world: { dungeonSize: world.地牢大小, roomMap: world.房间地图, visitedRooms: actor.visitedRooms },
      placement: { isAvailable: (...args) => available(runtime, actor, pet, record, ...args) },
    },
    x,
    y,
  );
}

function entityDamage(runtime, actor, record, target) {
  const method = target.受伤;
  record.check();
  return record.guard((...args) => {
    if (!isWorldWeaponTarget(runtime, target)) return;
    return record.allow(['获得经验', '受伤'], () =>
      invokeWorldActorMonsterDamage(runtime, actor, target, method, args, record.check),
    );
  });
}

function managementEffects(runtime, actor, pet, base, record) {
  const select = (fn) => () => record.guard(fn);
  return {
    getCollect: select((item, direct) =>
      runActorInventoryOperation(runtime, actor, 'collectItem', item, direct),
    ),
    getFindPlacement: select((x, y) => findPlacement(runtime, actor, pet, record, x, y)),
    getCloseManagement: select(() => record.closeInteraction?.()),
    getRefreshSkills: select(noop),
    getRandom: select(() => runtime.state.game.prng()),
    getNotify: select(noop),
    getLog: select(noop),
    getRefreshInventory: select(noop),
    getRefreshEquipment: select(noop),
    getDeductGold: select((amount) =>
      deductInventoryGold(actor, amount, () => runtime.types.金币, record.check),
    ),
    getUsePet: () => record.method('使用'),
    getRefreshPet: () => record.method('更新宠物管理窗口'),
    getUnequipPet: () => record.method('卸下装备'),
    getItemName: (_owner, item) => record.guard(item.获取名称),
    getUnequipPlayerSlot: select((slot) => {
      const item = actor.equipment.get(slot);
      if (item) unequipPlayerItem(actor, item);
    }),
  };
}

function movementEffects(runtime, actor, pet, base, record, navigation, scope) {
  const select = (fn) => () => record.guard(fn);
  return {
    getRandom: select(() => runtime.state.game.prng()),
    getNow: select(() => runtimeDateNow(runtime)),
    getNotify: select(noop),
    getLog: select(noop),
    getCellEffect: select((...args) => runtime.rules.effects.计划显示格子特效(...args)),
    getCollectItem: select((item, direct) =>
      runActorInventoryOperation(runtime, actor, 'collectItem', item, direct),
    ),
    getPositionAvailable: select((...args) => available(runtime, actor, pet, record, ...args)),
    getAdjacentMove: select((...args) => runtime.rules.portals.快速检查相邻移动(...args)),
    getFindPlacement: select((x, y) => findPlacement(runtime, actor, pet, record, x, y)),
    getRender: select(() => runtime.rules.renderer.绘制()),
    getPath: select((...args) => navigation.gridPath(...args)),
    getDetourPath: select((...args) => {
      const world = runtime.state.world,
        cellTypes = runtime.data.单元格类型;
      return findPetDetourPath(
        {
          world: {
            size: world.地牢大小,
            dungeon: world.地牢,
            roomMap: world.房间地图,
            visitedRooms: actor.visitedRooms,
          },
          cellTypes: {
            wall: cellTypes.墙壁,
            lockedDoor: cellTypes.上锁的门,
            upstairs: cellTypes.楼梯上楼,
            downstairs: cellTypes.楼梯下楼,
          },
          geometry: { getMoveDirection: runtime.rules.geometry.getMoveDirection },
          portals: { canMoveAdjacent: runtime.rules.portals.快速检查相邻移动 },
          isSolidItem: (x, y) =>
            typeof runtime.types.栅栏 === 'function' &&
            world.地牢[y]?.[x]?.关联物品 instanceof runtime.types.栅栏,
          placement: { isAvailable: (...points) => available(runtime, actor, pet, record, ...points) },
        },
        ...args,
      );
    }),
    getLineOfSight: select((...args) => navigation.lineOfSight(...args)),
    getLanding: select((...args) => landPet(...args, scope())),
    getFindCollectible: () => record.method('寻找可拾取物品'),
    getFindFood: () => record.method('寻找可食用的物品'),
    getFindEnemy: () => record.method('寻找最近怪物目标'),
    getMove: () => record.method('移动到'),
    getAttack: () => record.method('攻击'),
    getTeleport: () => record.method('瞬移到玩家身旁'),
    getMovementDistance: () => record.readMovementDistance(),
    getItemName: (_owner, item) => record.guard(item.获取名称),
    getStatusType: () => record.statusType(),
    getRemoveItem: (_owner, item) => record.guard(item.移除自身),
    getDamagePet: () => record.method('受伤'),
    getCollectPotion: (_owner, item) =>
      record.guard(function (target) {
        const owner = getItemOwner(item);
        if (owner && owner !== actor) return false;
        return Reflect.apply(item.当被收集, item, [target, actor]);
      }),
    getWaterEffect: select((target, cell) => runtime.rules.environment.触发药水水域效果(target, cell, actor)),
  };
}

function combatEffects(runtime, actor, pet, base, record, navigation, movement) {
  const select = (fn) => () => record.guard(fn);
  return {
    getTargets: select((...args) => navigation.targets(...args)),
    getUseWeapon: (_owner, weapon) =>
      record.guard(function (...args) {
        if (actor.inventory.get(weapon.唯一标识) !== weapon || pet.自定义数据.get('装备')?.武器 !== weapon)
          return false;
        adoptWorldActorItem(runtime, actor, weapon, base);
        const frame = record.frame ?? record.capture();
        return record.allow(['获得经验', '受伤'], () =>
          withItemWorkflowCheck(weapon, frame.check, () =>
            Reflect.apply(getLocalPlayerItemUse(runtime, actor, weapon), weapon, args),
          ),
        );
      }),
    getDamageMonster: (_owner, target) => entityDamage(runtime, actor, record, target),
    getStraightPath: select((...args) => navigation.straightPath(...args)),
    getCellEffect: select((...args) => runtime.rules.effects.计划显示格子特效(...args)),
    getLog: select(noop),
    getNotify: select(noop),
    getRandom: select(() => runtime.state.game.prng()),
    getNow: select(() => runtimeDateNow(runtime)),
    getArmorDamage: (_owner, armor) => record.guard(armor.当被攻击),
    getDamagePet: () => record.method('受伤'),
    getRefreshPet: () => record.method('更新宠物管理窗口'),
    getPositionAvailable: movement.getPositionAvailable,
    getCanMove: select((...args) => navigation.canMove(...args)),
    getLanding: movement.getLanding,
    getDormancy: () => record.method('进入休眠'),
    getTriggerSkills: () => record.method('触发技能'),
    getSkillEffect: (_owner, _pet, callbacks, index) => record.guard(callbacks[index]),
  };
}

function skillEffects(runtime, actor, pet, record, navigation) {
  const select = (fn) => () => record.guard(fn);
  return {
    getRandom: select(() => runtime.state.game.prng()),
    getNow: select(() => runtimeDateNow(runtime)),
    getSchedule: () => record.schedule,
    getDamageMonster: (_owner, target) => entityDamage(runtime, actor, record, target),
    getFindEnemy: () => record.method('寻找最近怪物目标'),
    getStraightPath: select((...args) => navigation.straightPath(...args)),
    getLineOfSight: select((...args) => navigation.lineOfSight(...args)),
    getCellEffect: select((...args) => runtime.rules.effects.计划显示格子特效(...args)),
    getLog: select(noop),
    getNotify: select(noop),
    getRender: select(() => runtime.rules.renderer.绘制()),
    getStatusType: () => record.statusType(),
    getKnockback: (_owner, monster) => record.guard(monster.计算最大甩飞位置),
    getRestoreBackground: (_owner, monster) => record.guard(monster.恢复背景类型),
    getSavePosition: (_owner, monster) => record.guard(monster.保存新位置类型),
    getTerrainEffect: (_owner, monster) => record.guard(monster.处理地形效果),
  };
}

function worldPorts(runtime, pet, record) {
  const world = readers(record, () => runtime.state.world, [
    ['dungeon', '地牢'],
    ['size', '地牢大小'],
    ['floor', '当前层数'],
    ['roomMap', '房间地图'],
    ['monsterStatuses', '怪物状态表'],
  ]);
  Object.defineProperty(world, 'animations', {
    get() {
      record.check();
      const table = runtime.state.world.怪物动画状态;
      record.check();
      return {
        set: record.guard((target, value) => {
          if (target === pet) record.animations.set(table, value);
          return table.set(target, value);
        }),
      };
    },
  });
  Object.defineProperty(world, 'monsters', {
    get() {
      record.check();
      const result = runtime.state.world.所有怪物.filter((monster) => isWorldWeaponTarget(runtime, monster));
      record.check();
      return result;
    },
  });
  return world;
}

function typePorts(runtime, record) {
  return readers(record, () => runtime.types, [
    ['weapon', '武器类'],
    ['armor', '防御装备类'],
    ['potion', '药水类'],
    ['scroll', '卷轴类'],
    ['gold', '金币'],
    ['sniffer', '嗅探之鼻饰品'],
    ['scout', '陷阱先锋饰品'],
    ['trap', '陷阱基类'],
    ['invisibleTrap', '隐形毒气陷阱'],
    ['rangedTrap', '远射陷阱'],
    ['patrol', '巡逻怪物'],
    ['skeleton', '骷髅仆从'],
    ['teleport', '瞬间移动饰品'],
    ['web', '蛛网'],
    ['net', '渔网陷阱'],
    ['fire', '火焰物品'],
    ['poison', '毒液物品'],
    ['shrub', '灌木丛'],
    ['monster', '怪物'],
    ['smoke', '烟雾'],
    ['retaliationAccessory', '以牙还牙饰品'],
    ['archmage', '大魔法师'],
    ['minotaur', '米诺陶'],
    ['throneGuardian', '王座守护者'],
    ['bombMonster', '炸弹怪物'],
    ...['武器类', '防御装备类', '时间卷轴', '恢复之心饰品', '博士之卷饰品', '飞毛腿饰品'].map((name) => [
      name,
      name,
    ]),
  ]);
}

/** All native pet domains, with the real owner's navigation, inventory, status and reward paths. */
export function createWorldActorPetDomains(runtime, actor, pet, base, record) {
  const navigation = getWorldActorNavigation(runtime, actor);
  const world = worldPorts(runtime, pet, record),
    types = typePorts(runtime, record);
  const data = readers(record, () => runtime.data, [
    ['cellTypes', '单元格类型'],
    ['monsterStates', '怪物状态'],
    ['effectColors', '效果颜色编号映射'],
    ['effectNames', '效果名称编号映射'],
  ]);
  const management = { world, types, effects: managementEffects(runtime, actor, pet, base, record) };
  const movement = { world, types, data, getStatusType: () => record.statusType() };
  movement.effects = movementEffects(runtime, actor, pet, base, record, navigation, () => ({
    actor,
    ports: movement,
    getStatusType: () => record.statusType(),
  }));
  const combat = {
    world,
    types,
    effects: combatEffects(runtime, actor, pet, base, record, navigation, movement.effects),
  };
  const skills = {
    world,
    types,
    data,
    getStatusType: () => record.statusType(),
    settings: {
      get initialEnergy() {
        record.check();
        return runtime.state.game.自定义全局设置.初始能量值;
      },
    },
    effects: skillEffects(runtime, actor, pet, record, navigation),
  };
  const view = {
    types: runtime.types,
    panel: { current: null },
    inventoryVisible: false,
    effects: {
      getAction: (_owner, _pet, name) =>
        name === '打开宠物管理窗口' ? () => record.openInteraction?.() : record.method(name),
      getItemName: (_owner, item) => record.guard(item.获取名称),
    },
  };
  return {
    inventory: base.inventory,
    petManagement: management,
    petMovement: movement,
    petCombat: combat,
    petSkills: skills,
    petView: view,
  };
}
