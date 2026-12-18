import { createWorldActorWeaponWorkflow } from './world-actor-weapon-workflow.js';
import { isCurrentWorldActorWeaponBinding, isRetiredWorldActorWeapon } from './world-actor-weapons.js';
import { createWorldActorMobilityTraversal } from './world-actor-mobility-traversal.js';
import { createWorldActorGrapple } from './world-actor-grapple.js';
import { selectActorLanding } from './player-landing-selector.js';
import { boundWorldWeaponRange } from './world-actor-targeting.js';
import { callWeaponPort, invokeWeaponMethod } from '../features/combat/weapon-calls.js';

const scopes = new WeakMap();

/** Exact registered continuations share the activation scope, including a last-use hook. */
export function createWorldActorMobilityScope(runtime, execution, operation) {
  const cached = scopes.get(execution);
  if (cached) {
    if (cached.runtime !== runtime) throw new TypeError('Mobility belongs to another runtime');
    cached.scope.check();
    return cached.scope;
  }
  const workflow = createWorldActorWeaponWorkflow(runtime, execution);
  const { actor, item, ports: weapon } = execution;
  const { inventory, attributes, data, id } = workflow;
  const position = actor.position,
    statuses = actor.statuses;
  const origin = { x: position.x, y: position.y };
  const isCharge = operation === 'charge';
  let admittedRange;
  let retiredAtLanding = false;
  let landed = false,
    scope;
  const samePrivateState = () =>
    isCurrentWorldActorWeaponBinding(runtime, actor, item, weapon) &&
    actor.inventory === inventory &&
    actor.attributes === attributes &&
    actor.position === position &&
    actor.statuses === statuses &&
    item.自定义数据 === data &&
    ((item.唯一标识 === id && id != null && inventory.get(id) === item) ||
      isRetiredWorldActorWeapon(runtime, actor, item, weapon) ||
      (landed && retiredAtLanding && item.唯一标识 === null && ![...inventory.values()].includes(item)));
  const current = () => workflow.current() && samePrivateState();
  const mobile = () =>
    attributes.当前生命值 > 0 &&
    !(attributes.允许移动 > 0) &&
    !statuses.some((status) => status.类型 === '冻结' || status.类型 === '牵制');
  const check = (target) => {
    execution.check(target);
    // A successful landing may change the shared floor. Only the already selected private
    // settlement may finish afterwards; new movement still requires the original full lifetime.
    if (!samePrivateState() || (!landed && !workflow.current()))
      throw new TypeError('Actor mobility private state or world changed');
  };
  const traversal = createWorldActorMobilityTraversal(runtime, actor, () => workflow.scope.check());
  const range = () =>
    isCharge
      ? callWeaponPort(scope, weapon, 'getFinalWeaponAttackRange', [item])
      : boundWorldWeaponRange(runtime, data.get('攻击范围'));
  const stat = (name) =>
    callWeaponPort(
      scope,
      weapon,
      {
        attack: 'getWeaponAttackPower',
        cooldown: 'getFinalWeaponCooldown',
        durability: 'getWeaponDurabilityCost',
      }[name],
      [item],
    );
  const available = () => {
    if (id == null || !current())
      throw new TypeError('Mobility requires its original available inventory item');
    if (inventory.get(id) !== item && !workflow.scope.isRetired())
      throw new TypeError('Mobility item is unavailable');
  };
  const effect = (name) => (owner) => {
    check();
    if (owner !== actor) throw new TypeError('Mobility requires its explicit actor');
    return callWeaponPort(scope, weapon, name);
  };
  scope = Object.freeze({
    ...execution,
    check,
    ports: {
      ...weapon,
      getMobilityStat: (name) => (name === 'range' ? range() : stat(name)),
      canContinueMobility: () =>
        mobile() && !actor.isGrappling && position.x === origin.x && position.y === origin.y,
      canStartMobility(user) {
        workflow.scope.requireAvailable();
        const cost = data.get('能量消耗');
        const initial = callWeaponPort(scope, weapon, 'getInitialEnergy');
        const allowed =
          (!isCharge || user === position) &&
          item.堆叠数量 > 0 &&
          mobile() &&
          !actor.isGrappling &&
          Number.isFinite(data.get('冷却剩余')) &&
          data.get('冷却剩余') >= 0 &&
          Number.isFinite(data.get('攻击范围')) &&
          data.get('攻击范围') > 0 &&
          range() > 0 &&
          Number.isFinite(data.get('耐久')) &&
          data.get('耐久') > 0 &&
          (!isCharge ||
            (Number.isFinite(cost) &&
              cost >= 0 &&
              Number.isFinite(initial) &&
              initial > 0 &&
              Number.isFinite(attributes.当前能量值) &&
              Number.isFinite(stat('attack')) &&
              stat('attack') >= 0));
        if (allowed) admittedRange = range();
        return allowed;
      },
      createGrappleOperation: (path) =>
        createWorldActorGrapple(runtime, scope, path, {
          current,
          available,
          mobile,
          range: () => (workflow.scope.isRetired() ? admittedRange : range()),
          traversal,
          schedule: workflow.lifetime.domains.weapon.getSetTimeout(),
        }),
      world: {
        dungeon: workflow.lifetime.dungeon,
        size: runtime.state.world.地牢大小,
        roomMap: runtime.state.world.房间地图,
        cellTypes: runtime.data.单元格类型,
      },
      types: { pet: runtime.types.宠物 },
      settings: {
        get initialEnergy() {
          return callWeaponPort(scope, weapon, 'getInitialEnergy');
        },
      },
      effects: {
        getMethod(owner, receiver, name) {
          check(receiver);
          if (owner !== actor) throw new TypeError('Mobility method requires its actor');
          if (name === '受伤' && receiver !== item)
            return callWeaponPort(scope, weapon, 'getTargetDamage', [receiver], receiver);
          const method = receiver[name];
          check(receiver);
          return receiver === item && execution.getBuiltinWeaponMethod?.(method)
            ? (...args) => invokeWeaponMethod(execution, receiver, method, args)
            : method;
        },
        getNotify: effect('getNotify'),
        getSpendEnergy: effect('getSpendEnergy'),
        getDestroyItem: effect('getDestroyItem'),
        getRefreshEquipment: effect('getRefreshEquipment'),
        getCellEffect: effect('getCellEffect'),
        getRender: effect('getDraw'),
        getCanMove: () => traversal.canMove,
        getCanMoveStraight: () => traversal.canMoveStraight,
        getFindPath: () => traversal.findPath,
        getLanding:
          () =>
          (...args) => {
            workflow.scope.check();
            retiredAtLanding = workflow.scope.isRetired();
            const result = Reflect.apply(selectActorLanding(runtime, actor), undefined, args);
            landed = true;
            return result;
          },
        getUpdateViewport: () => () => {},
      },
    },
  });
  check();
  scopes.set(execution, { runtime, scope });
  return scope;
}
