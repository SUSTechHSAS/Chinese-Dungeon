import {
  actorCapabilityDomains,
  createCapabilityProvider,
  getCapabilityProvider,
  isCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

/** Cave vision is independent from landing side effects and shared-cell presentation. */
export const visionCapabilityNames = Object.freeze(['getPath', 'onReveal']);

/** Build an immutable provider whose owner is recorded outside the public capability shape. */
export function createActorVisionCapabilityProvider(actor, capabilities) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.vision,
    label: 'Vision',
    capabilities,
    requiredCapabilities: visionCapabilityNames,
    availableCapabilities: visionCapabilityNames,
  });
}

/** Register only an actor already owned by this runtime's PlayerDirectory. */
export function registerVisionCapabilityProvider(runtime, actor, provider) {
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.vision);
}

export function getRegisteredVisionCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.vision);
}

/** Convert actor selectors into the explicit observer port consumed by the pure vision rule. */
export function createActorVisionEffects(actor, provider) {
  if (!isCapabilityProvider(actor, provider, actorCapabilityDomains.vision))
    throw new TypeError(`Vision capability provider is not owned by actor: ${actor.id}`);
  return {
    getPath: () => provider.getPath(actor),
    onReveal: (_actor, x, y) => provider.onReveal(actor, x, y),
  };
}

/** Resolve only a registered non-local provider; there is no local fallback here. */
export function resolveVisionCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.vision);
}
