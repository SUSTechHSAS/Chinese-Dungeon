import {
  actorCapabilityDomains,
  createCapabilityProvider,
  getCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

/** Opening a dialogue session is separate from nearby-NPC discovery and from dialogue actions. */
export const dialogueSessionCapabilityNames = Object.freeze(['openDialogue']);

/** Build an immutable session provider whose owner cannot be inferred from a local closure. */
export function createActorDialogueSessionCapabilityProvider(actor, capabilities) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.dialogueSession,
    label: 'Dialogue session',
    capabilities,
    requiredCapabilities: dialogueSessionCapabilityNames,
    availableCapabilities: dialogueSessionCapabilityNames,
  });
}

/** Register only an actor already owned by this runtime's PlayerDirectory. */
export function registerDialogueSessionCapabilityProvider(runtime, actor, provider) {
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.dialogueSession);
}

export function getRegisteredDialogueSessionCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.dialogueSession);
}

/** Resolve only a registered non-local session provider; local compatibility remains in the controller. */
export function resolveDialogueSessionCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.dialogueSession);
}
