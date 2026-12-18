import { damageActor } from '../features/player/actor-damage.js';
import { createActorDamageEffects } from '../features/player/actor-damage-effects.js';
import { createDamageEffectSelectors, resolveDamageEffectSelectors } from './player-damage-selectors.js';
import { getLocalActor } from './actor-directory.js';
import { finishWorldSurvivalStoneForActor } from './world-survival-stone.js';
import { isWorldActorPresent } from './world-actor-presence.js';

const adapters = new WeakMap();

function damageWorld(runtime) {
  return {
    get dungeon() {
      return runtime.state.world.地牢;
    },
    get size() {
      return runtime.state.world.地牢大小;
    },
    get cellTypes() {
      return runtime.data.单元格类型;
    },
    get challengeActive() {
      return runtime.state.game.生存挑战激活;
    },
    set challengeActive(value) {
      runtime.state.game.生存挑战激活 = value;
    },
    finishSurvivalChallenge(actor, reason) {
      if (!runtime.nativeHost || runtime.state.network?.联机模式) return false;
      if (reason) finishWorldSurvivalStoneForActor(runtime, actor, reason);
      // Native challenges have an exact owner. Never run the global legacy
      // critical-health branch for a teammate or pay a second time after down.
      return true;
    },
    /** Any player's body on the cell, other than the one being knocked back. */
    playerAt(x, y, except) {
      return (runtime.players?.list() ?? []).some(
        (actor) => actor !== except && isWorldActorPresent(runtime, actor) && actor.position.x === x && actor.position.y === y,
      );
    },
  };
}

function damageTypes(runtime) {
  const types = {};
  for (const [name, key] of [
    ['smoke', '烟雾'],
    ['monster', '怪物'],
    ['pyromaniac', '纵火狂'],
    ['bombMonster', '炸弹怪物'],
    ['defenseEquipment', '防御装备类'],
    ['guardianArmor', '守卫者盔甲'],
    ['pet', '宠物'],
    ['emptyBucket', '空桶'],
    ['challengeMonument', '挑战石碑'],
  ])
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  Object.defineProperty(types, 'dodgeBuff', { get: () => runtime.data.融合Buff类型.闪避几率 });
  return types;
}

/**
 * Damage settlement with actor-scoped capabilities.
 * UI callbacks (equipment refresh, death panel, victory display) are selected per victim.
 */
export function damageLocalPlayer(runtime, damage, source, victim = null) {
  if (!adapters.has(runtime)) {
    const local = getLocalActor(runtime);
    adapters.set(runtime, {
      local,
      world: damageWorld(runtime),
      types: damageTypes(runtime),
      selectors: createDamageEffectSelectors(runtime, local),
    });
  }
  const { local, world, types, selectors: localSelectors } = adapters.get(runtime);
  const actor = victim || local;
  if (!isWorldActorPresent(runtime, actor)) return false;
  if (actor !== local) {
    const registered = runtime.players?.has?.(actor.id) && runtime.players.require(actor.id) === actor;
    const selectors = registered ? resolveDamageEffectSelectors(runtime, actor, local, localSelectors) : null;
    if (!registered || !selectors) {
      runtime.platform?.console?.warn?.(
        `伤害玩家：拒绝把伤害结算给未装配能力的非本地玩家 ${String(actor.id)}（需要显式 actor capability provider）`,
      );
      return false;
    }
    return damageActor(actor, damage, source, world, types, createActorDamageEffects(actor, selectors));
  }
  const effects = createActorDamageEffects(actor, localSelectors);
  return damageActor(actor, damage, source, world, types, effects);
}
