import { deductInventoryGold } from '../features/inventory/currency.js';
import { callWeaponPort } from '../features/combat/weapon-calls.js';
import { fireSniperAtTarget } from '../features/combat/sniper-shot.js';
import { createWorldActorWeaponWorkflow } from './world-actor-weapon-workflow.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';
import {
  isWorldActorWeaponBusy,
  observeWorldActorWeaponUse,
  trackWorldActorWeaponWork,
} from './world-actor-weapons.js';
import { withMultiplayerPresentationBatch } from './presentation-batch.js';

const sessions = new WeakMap();
const refused = () => ({ used: false, killed: false });

function recordsFor(runtime) {
  if (!sessions.has(runtime)) {
    sessions.set(runtime, new WeakMap());
    const clear = () => {
      for (const actor of runtime.players.list()) cancelWorldActorSniper(runtime, actor);
    };
    const off = [
      runtime.events?.on?.('team:arrived', clear),
      runtime.events?.on?.('actor:down', ({ id }) => {
        if (runtime.players.has(id)) cancelWorldActorSniper(runtime, runtime.players.require(id));
      }),
    ];
    runtime.onDispose?.(() => {
      clear();
      for (const remove of off) if (typeof remove === 'function') remove();
      sessions.delete(runtime);
    });
  }
  return sessions.get(runtime);
}

export function cancelWorldActorSniper(runtime, actor, item) {
  const record = sessions.get(runtime)?.get(actor);
  if (record && (!item || record.item === item)) record.finish();
}

/** Native sniper rules with private gold/stats, a grid-coordinate target session and no canvas.
 * The gun remains the damage source so teleport immunity recognizes it; the weapon domain
 * carries the actual shooter's kill credit separately. A complete intent may also fire directly.
 */
export function createWorldSniperScope(runtime, execution) {
  const workflow = createWorldActorWeaponWorkflow(runtime, execution);
  const { scope, lifetime, inventory, data, id } = workflow;
  const { actor, item, ports: weapon } = scope;
  const records = recordsFor(runtime);
  let record = null,
    paid = false,
    firearm;
  const selected = (owner, name) => {
    scope.check();
    if (owner !== actor) throw new TypeError('Sniper requires its weapon actor');
    return callWeaponPort(scope, weapon, name);
  };
  const stat = (name, target) => {
    if (target !== item) throw new TypeError('Sniper stat requires its own weapon');
    return callWeaponPort(scope, weapon, name, [item]);
  };
  const point = (x, y) =>
    Number.isSafeInteger(runtime.state.world.地牢大小) &&
    runtime.state.world.地牢大小 > 0 &&
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < runtime.state.world.地牢大小 &&
    y < runtime.state.world.地牢大小 &&
    Boolean(lifetime.dungeon[y]?.[x]);
  const current = () => workflow.current() && item.唯一标识 === id && inventory.get(id) === item;
  const canBegin = (user) => {
    scope.check();
    if (user !== undefined && user !== actor.position)
      throw new TypeError('Sniper origin belongs to another actor');
    if (scope.isRetired() || paid || !current()) return false;
    scope.requireAvailable();
    if (
      !(actor.attributes.当前生命值 > 0) ||
      !point(actor.position.x, actor.position.y) ||
      !Number.isSafeInteger(item.堆叠数量) ||
      item.堆叠数量 <= 0 ||
      data.get('冷却剩余') !== 0 ||
      (data.has('静默回合') && (!Number.isFinite(data.get('静默回合')) || data.get('静默回合') > 0))
    )
      return false;
    const cost = data.get('金币消耗'),
      durability = data.get('耐久');
    const power = stat('getWeaponAttackPower', item);
    if (
      !Number.isSafeInteger(cost) ||
      cost < 0 ||
      !Number.isFinite(durability) ||
      durability <= 0 ||
      !Number.isFinite(power) ||
      power < 0
    )
      return false;
    for (const coin of inventory.values()) {
      scope.check(coin);
      if (coin instanceof runtime.types.金币 && (!Number.isSafeInteger(coin.堆叠数量) || coin.堆叠数量 < 0))
        return false;
    }
    return true;
  };
  const finishTargeting = () => record?.finish();
  const fire = (gridX, gridY, handle = fireSniperAtTarget, selection = record) => {
    if (!current() || (selection && !selection.current())) {
      selection?.finish();
      return refused();
    }
    // The native equipment burst toggles aim, not bullets. Only actual shots reserve the item.
    if (isWorldActorWeaponBusy(item)) return refused();
    try {
      if (!point(gridX, gridY) || !canBegin()) return refused();
      const target = lifetime.dungeon[gridY][gridX].关联怪物;
      if (
        !isWorldWeaponTarget(runtime, target) ||
        target.状态 !== runtime.data.怪物状态.活跃 ||
        target.x !== gridX ||
        target.y !== gridY
      )
        return refused();
      const release = trackWorldActorWeaponWork(item);
      try {
        return observeWorldActorWeaponUse(item, () =>
          withMultiplayerPresentationBatch(runtime, () => {
            // A hit/effect may synchronously arm a new selection, including on this same scope.
            // Finishing this shot must only clear the callback captured when the shot began.
            handle(
              { ...firearm, ports: { ...firearm.ports, finishTargeting: () => selection?.finish() } },
              gridX,
              gridY,
            );
            return paid;
          }),
        );
      } finally {
        release();
      }
    } finally {
      selection?.finish();
    }
  };
  firearm = Object.freeze({
    ...scope,
    fireAt: fire,
    ports: {
      online: false,
      types: {
        get pet() {
          return runtime.types.宠物;
        },
        get gold() {
          return runtime.types.金币;
        },
      },
      world: {
        get dungeon() {
          scope.check();
          return lifetime.dungeon;
        },
        get cellTypes() {
          return runtime.data.单元格类型;
        },
        get monsterStates() {
          return runtime.data.怪物状态;
        },
      },
      canBeginUse: canBegin,
      canAttackTarget(target) {
        scope.check();
        return isWorldWeaponTarget(runtime, target);
      },
      finishTargeting,
      cancelTargeting() {
        scope.check();
        cancelWorldActorSniper(runtime, actor);
        actor.itemTargetHandler = null;
      },
      getWeaponAttackPower(target) {
        const value = stat('getWeaponAttackPower', target);
        if (!Number.isFinite(value) || value < 0) throw new RangeError('Invalid owned sniper damage');
        return value;
      },
      getFinalWeaponCooldown: (target) => stat('getFinalWeaponCooldown', target),
      getWeaponDurabilityCost: (target) => stat('getWeaponDurabilityCost', target),
      getFinalWeaponAttackRange: (target) => stat('getFinalWeaponAttackRange', target),
      effects: {
        getMethod(owner, receiver, name) {
          scope.check(receiver);
          if (owner !== actor) throw new TypeError('Sniper method requires its actor');
          return name === '受伤'
            ? callWeaponPort(scope, weapon, 'getTargetDamage', [receiver], receiver)
            : receiver[name];
        },
        getNotify: (owner) => selected(owner, 'getNotify'),
        getDestroyItem: (owner) => selected(owner, 'getDestroyItem'),
        getRefreshEquipment: (owner) => selected(owner, 'getRefreshEquipment'),
        getCellEffect: (owner) => selected(owner, 'getCellEffect'),
        getLineCells(owner) {
          scope.check();
          if (owner !== actor) throw new TypeError('Sniper geometry requires its actor');
          return runtime.rules.geometry.获取直线格子;
        },
        getDeductGold(owner) {
          scope.check();
          if (owner !== actor) throw new TypeError('Sniper payment requires its actor');
          return (amount) => {
            scope.requireAvailable();
            if (paid || !Number.isSafeInteger(amount) || amount < 0) return false;
            paid = deductInventoryGold(
              actor,
              amount,
              () => runtime.types.金币,
              (target) => scope.check(target),
            );
            return paid;
          };
        },
        getTargetHandler(owner) {
          scope.check();
          if (owner !== actor) throw new TypeError('Sniper targeting requires its actor');
          return (captured, handle) => {
            if (captured !== firearm || handle !== fireSniperAtTarget)
              throw new TypeError('Invalid sniper target continuation');
            const equipment = actor.equipment,
              slot = item.装备槽位,
              page = actor.equipmentPage;
            const equipped = equipment.get(slot) === item;
            const next = {
              item,
              handler: (x, y) => fire(x, y, handle, next),
              current: () =>
                records.get(actor) === next &&
                actor.itemTargetHandler === next.handler &&
                current() &&
                actor.attributes.当前生命值 > 0 &&
                item.装备槽位 === slot &&
                (!equipped ||
                  (actor.equipment === equipment &&
                    actor.equipmentPage === page &&
                    equipment.get(slot) === item)),
              finish() {
                if (records.get(actor) !== next) return;
                records.delete(actor);
                if (actor.itemTargetHandler === next.handler) actor.itemTargetHandler = null;
              },
            };
            record = next;
            records.set(actor, record);
            return record.handler;
          };
        },
      },
    },
  });
  return firearm;
}

export function fireWorldActorSniper(runtime, execution, x, y) {
  const record = sessions.get(runtime)?.get(execution.actor);
  if (record?.item === execution.item) {
    if (record.current()) return record.handler(x, y);
    record.finish();
  }
  return createWorldSniperScope(runtime, execution).fireAt(x, y);
}
