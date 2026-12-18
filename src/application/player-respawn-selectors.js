import {
  actorCapabilityDomains,
  bindCapabilityProvider,
  createCapabilityProvider,
  getCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

/** Respawn is a single actor operation; world/UI ports stay behind the owning provider. */
export const respawnCapabilityNames = Object.freeze(['respawn']);

/** Build an immutable capability whose owner cannot be inferred from a local fallback. */
export function createActorRespawnCapabilityProvider(actor, capabilities) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.respawn,
    label: 'Respawn',
    capabilities,
    requiredCapabilities: respawnCapabilityNames,
    availableCapabilities: respawnCapabilityNames,
  });
}

/** Register only an actor already owned by this runtime's PlayerDirectory. */
export function registerRespawnCapabilityProvider(runtime, actor, provider) {
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.respawn);
}

export function getRegisteredRespawnCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.respawn);
}

/** Resolve only an explicitly registered non-local provider. */
export function resolveRespawnCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.respawn);
}

/** Bind the selected actor to the capability consumed by the application operation. */
export function createActorRespawnEffects(actor, provider) {
  return bindCapabilityProvider(actor, provider, actorCapabilityDomains.respawn);
}
