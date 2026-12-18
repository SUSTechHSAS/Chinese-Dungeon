import {
  actorCapabilityDomains,
  createCapabilityProvider,
  getCapabilityProvider,
  isCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

/**
 * Item collection and shared-world dialogue actions remain separate capabilities.  This provider
 * only covers the actor-owned item side; shared switches use player-dialogue-world-selectors.js.
 */
export const dialogueActionCapabilityNames = Object.freeze([
  'getConstructor',
  'getCollectItem',
  'getNotify',
  'getPlaceItem',
  'getRender',
  'bindItem',
]);

export const remoteDialogueActionTypes = Object.freeze(['giveItem', 'toggleSwitch', 'selfDestruct']);

/** Build an immutable action provider whose owner is recorded outside the public shape. */
export function createActorDialogueActionCapabilityProvider(actor, capabilities) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.dialogueActions,
    label: 'Dialogue action',
    capabilities,
    requiredCapabilities: dialogueActionCapabilityNames,
    availableCapabilities: dialogueActionCapabilityNames,
  });
}

/** Return true only for a provider created for this exact actor. */
export function isActorDialogueActionCapabilityProvider(actor, provider) {
  return isCapabilityProvider(actor, provider, actorCapabilityDomains.dialogueActions);
}

function collectDialogueActions(entries, actions) {
  for (const entry of entries || []) {
    if (!entry || typeof entry !== 'object') continue;
    if (entry.type) actions.push(entry);
    collectDialogueActions(entry.actions, actions);
    collectDialogueActions(entry.defaultActions, actions);
    collectDialogueActions(entry.branches, actions);
    collectDialogueActions(entry.options, actions);
  }
}

/** Validate the small action set before a remote session can open, including nested branches. */
export function supportsRemoteDialogueConfiguration(configuration) {
  const actions = [];
  collectDialogueActions(configuration, actions);
  return actions.every((action) => remoteDialogueActionTypes.includes(action.type));
}

/** Adapt an actor-owned provider to the explicit effect ports consumed by dialogue/actions. */
export function createActorDialogueActionEffects(actor, provider) {
  if (!isActorDialogueActionCapabilityProvider(actor, provider))
    throw new TypeError(`Dialogue action capability provider is not owned by actor: ${actor.id}`);
  return {
    getConstructor: (_actor, name) => provider.getConstructor(actor, name),
    getCollectItem: () => provider.getCollectItem(actor),
    getNotify: () => provider.getNotify(actor),
    getPlaceItem: () => provider.getPlaceItem(actor),
    getRender: () => provider.getRender(actor),
    bindItem: (_actor, item) => provider.bindItem(actor, item),
  };
}

export function registerDialogueActionCapabilityProvider(runtime, actor, provider) {
  if (!isActorDialogueActionCapabilityProvider(actor, provider))
    throw new TypeError(`Dialogue action capability provider is not owned by actor: ${actor.id}`);
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.dialogueActions);
}

export function getRegisteredDialogueActionCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.dialogueActions);
}

export function resolveDialogueActionCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.dialogueActions);
}

export function resolveDialogueActionPorts(runtime, actor, local) {
  const provider = resolveDialogueActionCapabilityProvider(runtime, actor, local);
  return provider ? createActorDialogueActionEffects(actor, provider) : null;
}
