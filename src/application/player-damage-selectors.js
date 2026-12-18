import { selectActorLanding } from './player-landing-selector.js';
import {
  actorCapabilityDomains,
  createCapabilityProvider,
  getCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

/** Every effect selector is required for an admitted actor; no selector may fall back locally. */
export const damageCapabilityNames = Object.freeze([
  'isInvulnerable',
  'getRandom',
  'getLog',
  'getNotify',
  'getFloatingText',
  'getRefreshEquipment',
  'getDestroyItem',
  'getUpdateVictory',
  'getCanMove',
  'getLanding',
  'getRefreshViewport',
  'getDeath',
  'getRestoreChallengeArea',
  'getItemName',
  'getArmorDefense',
  'getPetDefense',
  'getChallengeReward',
  'getGameMode',
  'isKnockbackEnabled',
  'isExtremeMode',
  'canInterruptAutoMove',
  'interruptAutoMove',
]);

/** Build a provider whose ownership is explicit and cannot be inferred from a local closure. */
export function createActorDamageCapabilityProvider(actor, capabilities) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.combat,
    label: 'Damage',
    capabilities,
    requiredCapabilities: damageCapabilityNames,
    availableCapabilities: damageCapabilityNames,
  });
}

/** Register an actor-specific provider. Registration is explicit and never infers local ports. */
export function registerDamageCapabilityProvider(runtime, actor, provider) {
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.combat);
}

export function getRegisteredDamageCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.combat);
}

/**
 * Actor-scoped damage effect selectors.
 * Each selector takes an actor and returns the appropriate capability for that actor.
 * This enables cross-player damage settlement by assembling capabilities per victim.
 */

export function createDamageEffectSelectors(runtime, local) {
  return {
    isInvulnerable: (actor) => {
      // Editor invulnerability applies to the local player only
      return actor === local
        ? runtime.state.editor.调试无限生命
        : actor.attributes.开发者模式 === true && actor.attributes.调试无限生命 === true;
    },

    getRandom: (_actor) => runtime.state.game.prng,

    getLog: (_actor) => runtime.rules.notifications.添加日志,

    getNotify: (_actor) => runtime.rules.notifications.显示通知,

    getFloatingText: (_actor) => runtime.rules.effects.显示浮动文字,

    getRefreshEquipment: (actor) => {
      // Equipment refresh applies only to the local player's UI
      return actor === local ? runtime.rules.equipment.更新装备显示 : () => {};
    },

    getDestroyItem: (actor) => {
      // Item destruction applies only to the local player
      return actor === local ? runtime.rules.inventory.处理销毁物品 : () => {};
    },

    getUpdateVictory: (actor) => {
      // Victory conditions apply only to the local player
      if (actor !== local) return () => {};
      const update = runtime.rules.victory.更新胜利条件显示;
      return (...args) => Reflect.apply(update, undefined, [actor, ...args]);
    },

    getCanMove: (_actor) => runtime.rules.movement.检查移动可行性,

    getLanding: (actor) => selectActorLanding(runtime, actor),

    getRefreshViewport: (actor) => {
      // Viewport refresh applies only to the local player
      return actor === local ? runtime.rules.camera.更新视口 : () => {};
    },

    getDeath: (actor) => {
      // Death handling applies only to the local player
      return actor === local ? runtime.rules.lifecycle.玩家死亡 : () => {};
    },

    getRestoreChallengeArea: (_actor) => runtime.rules.rooms.恢复挑战区域,

    getItemName: (_actor, item) => item.获取名称,

    getArmorDefense: (_actor, item) => item.当被攻击,

    getPetDefense: (_actor, item) => item.当玩家被攻击,

    getChallengeReward: (_actor, item) => item.发放奖励,

    getGameMode: (_actor) => runtime.state.game.游戏状态,

    isKnockbackEnabled: (_actor) => runtime.state.game.游戏设置.受伤时击退,

    isExtremeMode: (_actor) => runtime.state.game.自定义游戏设置.极限模式,

    canInterruptAutoMove: (actor) => {
      // Auto-move interruption applies only to the local player
      return actor === local && runtime.state.game.游戏设置.自动移动可打断;
    },

    interruptAutoMove: (actor) => {
      // Auto-move interruption applies only to the local player
      if (actor === local && runtime.state.game.isAutoMoving) {
        runtime.state.game.moveQueue = [];
        runtime.state.game.isAutoMoving = false;
      }
    },
  };
}

/** Resolve the local compatibility selectors or an explicitly registered actor provider. */
export function resolveDamageEffectSelectors(runtime, actor, local, localSelectors) {
  if (actor === local) return localSelectors ?? createDamageEffectSelectors(runtime, local);
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.combat);
}
