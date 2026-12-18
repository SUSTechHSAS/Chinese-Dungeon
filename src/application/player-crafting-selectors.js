import { fusionOperationNames } from '../features/crafting/actor-fusion.js';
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

/** Fusion UI and inventory mutations are one capability family for the local adapter. */
export const craftingCapabilityNames = Object.freeze([...fusionOperationNames]);
export const fusionCapabilityNames = craftingCapabilityNames;

export function createActorCraftingCapabilityProvider(
  actor,
  capabilities,
  capabilitiesNames = craftingCapabilityNames,
) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.crafting,
    label: 'Crafting',
    capabilities,
    requiredCapabilities: capabilitiesNames,
    availableCapabilities: capabilitiesNames,
  });
}

export function registerCraftingCapabilityProvider(runtime, actor, provider) {
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.crafting);
}

export function getRegisteredCraftingCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.crafting);
}

export function resolveCraftingCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.crafting);
}

export function createActorCraftingEffects(
  actor,
  provider,
  requiredCapabilities = capabilityProviderMetadata(provider)?.capabilities || craftingCapabilityNames,
) {
  return bindCapabilityProvider(actor, provider, actorCapabilityDomains.crafting, requiredCapabilities);
}

export function isActorCraftingCapabilityProvider(actor, provider, capability = null) {
  return isCapabilityProvider(actor, provider, actorCapabilityDomains.crafting, capability);
}
