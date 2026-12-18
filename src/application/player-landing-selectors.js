import {
  actorCapabilityDomains,
  createCapabilityProvider,
  getCapabilityProvider,
  isCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

/**
 * Landing is a separate capability boundary from damage.  The provider is
 * deliberately limited to callbacks selected by the landing rule; shared
 * world/data/type snapshots remain the composition root's responsibility.
 */
export const landingCapabilityNames = Object.freeze([
  'getDamage',
  'getStatusEffect',
  'getLog',
  'getNotify',
  'getRandom',
  'getDestroyItem',
  'getRefreshEquipment',
  'getPotionArea',
  'getFailChallenge',
  'getResetPlayer',
  'getSwitchFloor',
  'getCollectItem',
  'getOneWayRoom',
  'getStartChallenge',
  'getEnterSpecialRoom',
  'getRemoveStatus',
  'getShowSign',
  'getUseItem',
  'getItemName',
  'getMonsterHealthBar',
  'isDialogueOpen',
  'hideTutorialSkip',
  'stopAutoMove',
  'enterTutorialRoom',
]);

/** Build an immutable provider whose owner cannot be inferred from a local closure. */
export function createActorLandingCapabilityProvider(actor, capabilities) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.landing,
    label: 'Landing',
    capabilities,
    requiredCapabilities: landingCapabilityNames,
    availableCapabilities: landingCapabilityNames,
  });
}

/** Register only an actor that is already explicitly owned by this runtime. */
export function registerLandingCapabilityProvider(runtime, actor, provider) {
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.landing);
}

export function getRegisteredLandingCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.landing);
}

/** Adapt actor selectors to the port shape consumed by the pure landing rule. */
export function createActorLandingEffects(actor, capabilities) {
  if (!isCapabilityProvider(actor, capabilities, actorCapabilityDomains.landing))
    throw new TypeError(`Landing capability provider is not owned by actor: ${actor.id}`);
  return {
    getDamage: () => capabilities.getDamage(actor),
    getStatusEffect: () => capabilities.getStatusEffect(actor),
    getLog: () => capabilities.getLog(actor),
    getNotify: () => capabilities.getNotify(actor),
    getRandom: () => capabilities.getRandom(actor),
    getDestroyItem: () => capabilities.getDestroyItem(actor),
    getRefreshEquipment: () => capabilities.getRefreshEquipment(actor),
    getPotionArea: () => capabilities.getPotionArea(actor),
    getFailChallenge: () => capabilities.getFailChallenge(actor),
    getResetPlayer: () => capabilities.getResetPlayer(actor),
    getSwitchFloor: () => capabilities.getSwitchFloor(actor),
    getCollectItem: () => capabilities.getCollectItem(actor),
    getOneWayRoom: () => capabilities.getOneWayRoom(actor),
    getStartChallenge: () => capabilities.getStartChallenge(actor),
    getEnterSpecialRoom: () => capabilities.getEnterSpecialRoom(actor),
    getRemoveStatus: (_actor, status) => capabilities.getRemoveStatus(actor, status),
    getShowSign: (_actor, sign) => capabilities.getShowSign(actor, sign),
    getUseItem: (_actor, item) => capabilities.getUseItem(actor, item),
    getItemName: (_actor, item) => capabilities.getItemName(actor, item),
    getMonsterHealthBar: (_actor, monster) => capabilities.getMonsterHealthBar(actor, monster),
    isDialogueOpen: () => capabilities.isDialogueOpen(actor),
    hideTutorialSkip: () => capabilities.hideTutorialSkip(actor),
    stopAutoMove: () => capabilities.stopAutoMove(actor),
    enterTutorialRoom: (_actor, roomId) => capabilities.enterTutorialRoom(actor, roomId),
  };
}

/** Resolve only an explicitly registered non-local provider; never copy local callbacks. */
export function resolveLandingCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.landing);
}
