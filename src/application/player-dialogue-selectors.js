import {
  actorCapabilityDomains,
  createCapabilityProvider,
  getCapabilityProvider,
  isCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

/** Forced landing dialogue is actor-owned independently from landing policy and UI rendering. */
export const dialogueCapabilityNames = Object.freeze(['isDialogueOpen', 'getNpcInteraction']);

/** Build an immutable provider whose owner cannot be inferred from a local closure. */
export function createActorDialogueCapabilityProvider(actor, capabilities) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.dialogue,
    label: 'Dialogue',
    capabilities,
    requiredCapabilities: dialogueCapabilityNames,
    availableCapabilities: dialogueCapabilityNames,
  });
}

/** Register only an actor already owned by this runtime's PlayerDirectory. */
export function registerDialogueCapabilityProvider(runtime, actor, provider) {
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.dialogue);
}

export function getRegisteredDialogueCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.dialogue);
}

/** Adapt actor selectors to the two forced-NPC-interaction ports used by the landing rule. */
export function createActorDialogueEffects(actor, provider) {
  if (!isCapabilityProvider(actor, provider, actorCapabilityDomains.dialogue))
    throw new TypeError(`Dialogue capability provider is not owned by actor: ${actor.id}`);
  return {
    isDialogueOpen: () => provider.isDialogueOpen(actor),
    getNpcInteraction: (_actor, npc) => provider.getNpcInteraction(actor, npc),
  };
}

/** Resolve only a registered non-local provider; local UI compatibility remains elsewhere. */
export function resolveDialogueCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.dialogue);
}
