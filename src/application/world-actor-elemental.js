import { getItemOwner, resolveItemDomain } from '../features/items/ownership.js';
import {
  callWeaponPort,
  invokeWeaponEffect,
  invokeWeaponMethod,
  selectWeaponMethod,
} from '../features/combat/weapon-calls.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { isWorldActor, playerBodies } from './actor-rules.js';
import { boundWorldWeaponRange } from './world-actor-targeting.js';

/** One elemental execution uses the wielder's weapon ports, never local navigation or HUD ports. */
export function createWorldElementalWandPorts(runtime, execution) {
  const { actor, item, ports: weapon } = execution;
  const dungeon = runtime.state.world.地牢;
  const inventory = actor.inventory;
  const data = item.自定义数据;
  const scope = Object.freeze({
    ...execution,
    check(target) {
      execution.check(target);
      if (
        !isWorldActor(runtime, actor) ||
        getItemOwner(item) !== actor ||
        resolveItemDomain(item, 'weapon', () => null)?.ports !== weapon ||
        runtime.state.world.地牢 !== dungeon ||
        actor.inventory !== inventory ||
        item.自定义数据 !== data
      )
        throw new TypeError('Elemental weapon execution lifetime changed');
    },
  });
  scope.check();
  const call = (name, ...args) => invokeWeaponEffect(scope, callWeaponPort(scope, weapon, name), args);
  const requireActor = (selected) => {
    scope.check();
    if (selected !== actor) throw new TypeError('Elemental wand requires its registered actor');
  };
  const world = {
    get dungeon() {
      scope.check();
      return dungeon;
    },
    get dungeonSize() {
      return callWeaponPort(scope, weapon, 'getSize');
    },
    get timers() {
      return callWeaponPort(scope, weapon, 'getWorldTimers');
    },
    set timers(value) {
      invokeWeaponEffect(scope, callWeaponPort(scope, weapon, 'getWorldTimersWriter'), [value]);
    },
  };
  const values = {};
  for (const [name, key] of [
    ['water', '水'],
    ['bloodWater', '血水'],
    ['ice', '冰'],
    ['bloodIce', '血冰'],
  ])
    Object.defineProperty(values, name, {
      get: () => callWeaponPort(scope, weapon, 'getEnvironmentType', [key]),
    });
  Object.defineProperties(values, {
    itemCellType: { get: () => runtime.data.单元格类型.物品 },
    colorTableLength: { get: () => runtime.data.颜色表.length },
    activeMonsterState: { get: () => callWeaponPort(scope, weapon, 'getActiveMonsterState') },
    copperMaterial: { get: () => runtime.data.材质.铜质 },
    effectColors: { get: () => runtime.data.效果颜色编号映射 },
    effectNames: { get: () => runtime.data.效果名称编号映射 },
  });
  const construct = (name, args) => {
    const Type = callWeaponPort(scope, weapon, 'getEntityType', [name]);
    const result = Reflect.construct(Type, args);
    scope.check();
    return result;
  };
  const createStatus = (args) => {
    const Type = callWeaponPort(scope, weapon, 'getOwnedStatusType');
    const result = Reflect.construct(Type, args);
    scope.check();
    return result;
  };
  const types = {
    getMonsterType: () => callWeaponPort(scope, weapon, 'getEntityType', ['怪物']),
    getAltarType: () => callWeaponPort(scope, weapon, 'getEntityType', ['祭坛类']),
    getBombType: () => callWeaponPort(scope, weapon, 'getEntityType', ['炸弹']),
    getFireType: () => callWeaponPort(scope, weapon, 'getEntityType', ['火焰物品']),
    createItem: (config) => construct('物品', [config]),
    createFireItem: (config) => construct('火焰物品', [config]),
    createStatusEffect: (...args) => createStatus(args),
    createPlayerStatusEffect(
      selected,
      type,
      color,
      icon,
      duration,
      remaining = null,
      source = null,
      strength = 1,
    ) {
      requireActor(selected);
      return createStatus([type, color, icon, duration, remaining, source, selected, strength]);
    },
  };
  const effects = {
    checkLineOfSight: (...args) => call('getLineOfSight', ...args),
    findPath: (...args) => call('getGridPath', ...args),
    getStraightPath: (...args) => call('getStraightPath', ...args),
    random: () => call('getRandom'),
    addLog: (...args) => call('getLog', ...args),
    notify: (...args) => call('getNotify', ...args),
    getNotify: (selected) => (requireActor(selected), callWeaponPort(scope, weapon, 'getNotify')),
    planCellEffects: (...args) => call('getCellEffect', ...args),
    setTimeout: (callback, delay) =>
      call(
        'getSetTimeout',
        () => {
          scope.check();
          return callback();
        },
        delay,
      ),
    render: () => call('getDraw'),
    refreshEquipment: () => call('getRefreshEquipment'),
    getDestroyItem: (selected) => (requireActor(selected), callWeaponPort(scope, weapon, 'getDestroyItem')),
    isPositionAvailable: (...args) => call('getPositionAvailable', ...args),
    placeItem: (...args) => call('getPlaceItem', ...args),
    getActiveEquipment: (selected) => (requireActor(selected), getActiveEquipment(actor)),
    spendEnergy: (selected, amount) => (requireActor(selected), call('getSpendEnergy', amount)),
    getActorAtCell: (selected, x, y) => {
      requireActor(selected);
      return playerBodies(runtime).find((body) => body.position.x === x && body.position.y === y) ?? null;
    },
    damageActor: (selected, victim, amount, kind) => {
      requireActor(selected);
      if (!playerBodies(runtime).includes(victim)) throw new TypeError('Foreign elemental victim');
      return runtime.rules.combat.伤害玩家.call(void 0, amount, kind, victim);
    },
    triggerEnchantments: (selected, source, targets) => {
      requireActor(selected);
      return invokeWeaponMethod(scope, source, selectWeaponMethod(scope, source, '触发通用附魔'), [targets]);
    },
    getEntityMethod: (entity, name) => callWeaponPort(scope, weapon, 'getEntityMethod', [entity, name]),
    isBuiltInLightningWaterHelper: (source, method) =>
      method === runtime.types.闪电链法杖?.prototype.电击水面,
    isBuiltInThunderConductionHelper: (source, method) =>
      method === runtime.types.雷电法杖?.prototype.传导雷电,
  };
  return {
    actor,
    scope,
    world,
    data: values,
    types,
    effects,
    boundRange: (range) => boundWorldWeaponRange(runtime, range),
    boundBounces: (count) => (Number.isSafeInteger(count) && count > 0 ? Math.min(count, 32) : 0),
  };
}
