import {
  actorCapabilityDomains,
  bindCapabilityProvider,
  createCapabilityProvider,
  getCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

/** Thief settlement mutates only the selected actor's currency and equipped item state. */
export const thiefCapabilityNames = Object.freeze([
  'countGold',
  'deductGold',
  'stealItem',
  'notify',
  'log',
  'refreshEquipment',
  'refreshInventory',
]);

export function createActorThiefCapabilityProvider(
  actor,
  capabilities,
  capabilitiesNames = thiefCapabilityNames,
) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.thief,
    label: 'Thief',
    capabilities,
    requiredCapabilities: capabilitiesNames,
    availableCapabilities: capabilitiesNames,
  });
}

export function registerThiefCapabilityProvider(runtime, actor, provider) {
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.thief);
}

export function getRegisteredThiefCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.thief);
}

export function resolveThiefCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.thief);
}

export function createActorThiefEffects(actor, provider, requiredCapabilities = thiefCapabilityNames) {
  return bindCapabilityProvider(actor, provider, actorCapabilityDomains.thief, requiredCapabilities);
}
