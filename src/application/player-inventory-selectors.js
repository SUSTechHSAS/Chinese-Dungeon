import {
  actorCapabilityDomains,
  bindCapabilityProvider,
  capabilityProviderMetadata,
  createCapabilityProvider,
  getCapabilityProvider,
  isCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

/** Inventory mutation stays split into four narrow actor operations. */
export const inventoryCapabilityNames = Object.freeze([
  'collectItem',
  'destroyItem',
  'dropItem',
  'sortInventory',
]);
export const inventoryCollectionCapabilityNames = Object.freeze(['collectItem']);
export const inventoryDestructionCapabilityNames = Object.freeze(['destroyItem']);
export const inventoryDropCapabilityNames = Object.freeze(['dropItem']);
export const inventorySortingCapabilityNames = Object.freeze(['sortInventory']);

export function createActorInventoryCapabilityProvider(
  actor,
  capabilities,
  capabilitiesNames = inventoryCapabilityNames,
) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.inventory,
    label: 'Inventory',
    capabilities,
    requiredCapabilities: capabilitiesNames,
    availableCapabilities: capabilitiesNames,
  });
}

export function registerInventoryCapabilityProvider(runtime, actor, provider) {
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.inventory);
}

export function getRegisteredInventoryCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.inventory);
}

export function resolveInventoryCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.inventory);
}

export function createActorInventoryEffects(
  actor,
  provider,
  requiredCapabilities = capabilityProviderMetadata(provider)?.capabilities || inventoryCapabilityNames,
) {
  return bindCapabilityProvider(actor, provider, actorCapabilityDomains.inventory, requiredCapabilities);
}

export function isActorInventoryCapabilityProvider(actor, provider, capability = null) {
  return isCapabilityProvider(actor, provider, actorCapabilityDomains.inventory, capability);
}
