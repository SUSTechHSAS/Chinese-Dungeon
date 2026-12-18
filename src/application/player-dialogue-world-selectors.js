import {
  actorCapabilityDomains,
  capabilityProviderMetadata,
  createCapabilityProvider,
  getCapabilityProvider,
  isCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

/** Shared switch writes are a separate capability from item construction and collection. */
export const dialogueWorldCapabilityNames = Object.freeze([
  'toggleSwitch',
  'getNotify',
  'getUpdateViewport',
  'getRender',
]);

export const dialogueSelfDestructCapabilityNames = Object.freeze([
  'selfDestruct',
  'getPlanCellEffect',
  'getRender',
]);

export const dialogueWorldProviderCapabilityNames = Object.freeze([
  ...dialogueWorldCapabilityNames,
  'selfDestruct',
  'getPlanCellEffect',
]);

/** Build an immutable provider whose owner is recorded outside the public shape. */
export function createActorDialogueWorldCapabilityProvider(
  actor,
  capabilities,
  capabilitiesNames = dialogueWorldCapabilityNames,
) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.dialogueWorld,
    label: 'Dialogue world',
    capabilities,
    requiredCapabilities: capabilitiesNames,
    availableCapabilities: capabilitiesNames,
  });
}

export function isActorDialogueWorldCapabilityProvider(actor, provider) {
  return isCapabilityProvider(actor, provider, actorCapabilityDomains.dialogueWorld);
}

/** Convert an actor-owned provider to the explicit ports consumed by dialogue/actions. */
export function createActorDialogueWorldEffects(
  actor,
  provider,
  requiredCapabilities = capabilityProviderMetadata(provider)?.capabilities || dialogueWorldCapabilityNames,
) {
  requiredCapabilities = [...requiredCapabilities];
  if (!isActorDialogueWorldCapabilityProvider(actor, provider))
    throw new TypeError(`Dialogue world capability provider is not owned by actor: ${actor.id}`);
  const available = new Set(capabilityProviderMetadata(provider)?.capabilities || []);
  if (
    requiredCapabilities.some((name) => !available.has(name)) ||
    requiredCapabilities.some((name) => typeof provider[name] !== 'function')
  )
    throw new TypeError('Missing actor dialogue world capability');
  const effects = {};
  if (requiredCapabilities.includes('toggleSwitch'))
    effects.toggleSwitch = (_actor, switchType) => provider.toggleSwitch(actor, switchType);
  if (requiredCapabilities.includes('selfDestruct'))
    effects.selfDestruct = (_actor, npc) => provider.selfDestruct(actor, npc);
  if (requiredCapabilities.includes('getNotify')) effects.getNotify = () => provider.getNotify(actor);
  if (requiredCapabilities.includes('getUpdateViewport'))
    effects.getUpdateViewport = () => provider.getUpdateViewport(actor);
  if (requiredCapabilities.includes('getRender')) effects.getRender = () => provider.getRender(actor);
  if (requiredCapabilities.includes('getPlanCellEffect'))
    effects.getPlanCellEffect = () => provider.getPlanCellEffect(actor);
  return effects;
}

export function registerDialogueWorldCapabilityProvider(runtime, actor, provider) {
  if (!isActorDialogueWorldCapabilityProvider(actor, provider))
    throw new TypeError(`Dialogue world capability provider is not owned by actor: ${actor.id}`);
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.dialogueWorld);
}

export function getRegisteredDialogueWorldCapabilityProvider(runtime, actor) {
  return getCapabilityProvider(runtime, actor, actorCapabilityDomains.dialogueWorld);
}

export function resolveDialogueWorldCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.dialogueWorld);
}

export function resolveDialogueWorldPorts(
  runtime,
  actor,
  local,
  requiredCapabilities = dialogueWorldCapabilityNames,
) {
  const provider = resolveDialogueWorldCapabilityProvider(runtime, actor, local);
  if (!provider) return null;
  const available = capabilityProviderMetadata(provider)?.capabilities || dialogueWorldCapabilityNames;
  if (!requiredCapabilities.every((name) => available.includes(name))) return null;
  return createActorDialogueWorldEffects(actor, provider, requiredCapabilities);
}
