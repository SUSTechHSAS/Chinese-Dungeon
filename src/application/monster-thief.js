import { deductInventoryGold } from '../features/inventory/currency.js';
import {
  createActorThiefEffects,
  createActorThiefCapabilityProvider,
  resolveThiefCapabilityProvider,
} from './player-thief-selectors.js';
import { getActorGoldTotal } from '../features/monsters/thief-steal.js';
import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { captureMonsterActorTarget } from './monster-target-lifecycle.js';
import { getLocalActor } from './actor-directory.js';

const localScopes = new WeakMap();
const localAttackScopes = new WeakMap();

/** Take a stolen item out of a player's equipment and backpack (any player's body). */
export function removeStolenItem(actor, item) {
  actor.equipment.delete(item.装备槽位);
  item.已装备 = false;
  item.装备槽位 = null;
  actor.inventory.delete(item.唯一标识);
  item.已装备 = false;
  item.装备槽位 = null;
}

/** Assemble a thief operation for one actor; foreign actors require explicit registration. */
export function resolveMonsterThiefScope(runtime, actor) {
  if (!actor) return null;
  const local = getLocalActor(runtime);
  let provider = null;
  if (actor === local) {
    if (!localScopes.has(runtime)) {
      localScopes.set(
        runtime,
        createActorThiefCapabilityProvider(actor, {
          countGold: (owner, Gold) => getActorGoldTotal(owner, Gold),
          deductGold: (owner, amount, Gold) => deductInventoryGold(owner, amount, () => Gold),
          stealItem: (owner, item) => removeStolenItem(owner, item),
          notify: (_owner, ...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
          log: (_owner, ...args) => runtime.rules.notifications.添加日志.call(void 0, ...args),
          refreshEquipment: () => runtime.rules.equipment.更新装备显示.call(void 0),
          refreshInventory: () => runtime.rules.inventory.更新背包显示.call(void 0),
        }),
      );
    }
    provider = localScopes.get(runtime);
  } else {
    provider = resolveThiefCapabilityProvider(runtime, actor, local);
  }
  if (!provider) {
    runtime.platform?.console?.warn?.('拒绝未装配的盗贼 actor capability: ' + String(actor.id));
    return null;
  }
  const effects = createActorThiefEffects(actor, provider);
  return {
    actor,
    types: {
      magnet: runtime.types.磁铁,
      weapon: runtime.types.武器类,
      armor: runtime.types.防御装备类,
      gold: runtime.types.金币,
    },
    effects: {
      getRandom: () => runtime.state.game.prng,
      getGoldTotal: (owner) => () => effects.countGold(runtime.types.金币),
      getDeductGold: (owner) => (amount) => effects.deductGold(amount, runtime.types.金币),
      getStealItem: () => (item) => effects.stealItem(item),
      getNotify:
        (owner) =>
        (...args) =>
          effects.notify(...args),
      getLog:
        (owner) =>
        (...args) =>
          effects.log(...args),
      getRefreshEquipment:
        (owner) =>
        (...args) =>
          effects.refreshEquipment(...args),
      getRefreshInventory:
        (owner) =>
        (...args) =>
          effects.refreshInventory(...args),
    },
  };
}

/** Assemble the attack entry for the current runtime actor; theft still resolves its target owner. */
export function getLocalMonsterThiefAttackPorts(runtime, actor) {
  const local = getLocalActor(runtime);
  if (actor !== local) throw new TypeError('Thief attack requires this runtime local actor');
  if (!localAttackScopes.has(runtime)) {
    const check = (selectedActor) => {
      if (selectedActor !== local) throw new TypeError('Thief attack actor does not match this runtime');
    };
    const targeting = getLocalMonsterTargetingScope(runtime);
    localAttackScopes.set(runtime, {
      actor: local,
      effects: {
        captureTargetActor: (body) => captureMonsterActorTarget(runtime, body),
        getMonsterStatus(selectedActor) {
          check(selectedActor);
          return (monster) => runtime.state.world.怪物状态表.get(monster);
        },
        getSkillTarget(selectedActor) {
          check(selectedActor);
          return (monster) => resolveMonsterSkillTarget(targeting, monster);
        },
      },
      thief: {
        resolveScope(selectedActor, targetActor) {
          check(selectedActor);
          return resolveMonsterThiefScope(runtime, targetActor);
        },
      },
    });
  }
  return localAttackScopes.get(runtime);
}
