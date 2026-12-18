import {
  actorCapabilityDomains,
  capabilityProviderMetadata,
  createCapabilityProvider,
  getCapabilityProvider,
  isCapabilityProvider,
  registerCapabilityProvider,
  resolveActorCapabilityProvider,
} from './actor-capability-provider.js';

export const tradingCapabilityNames = Object.freeze(['openMerchantWindow']);
export const tradingSessionCapabilityNames = Object.freeze(['openMerchantWindow']);
export const tradingSettlementCapabilityNames = Object.freeze(['settleAcquisitionSale']);
export const tradingPurchaseCapabilityNames = Object.freeze(['purchaseMerchantItem']);
export const npcCapabilityNames = Object.freeze([
  'openAcquisitionWindow',
  'runGamblerInteraction',
  'runMercenaryInteraction',
]);

export function createActorTradingCapabilityProvider(
  actor,
  capabilities,
  capabilitiesNames = tradingCapabilityNames,
) {
  return createCapabilityProvider(actor, {
    domain: actorCapabilityDomains.trading,
    label: 'Trading',
    capabilities,
    requiredCapabilities: capabilitiesNames,
    availableCapabilities: capabilitiesNames,
  });
}

export function registerTradingCapabilityProvider(runtime, actor, provider) {
  return registerCapabilityProvider(runtime, actor, provider, actorCapabilityDomains.trading);
}

export function resolveTradingCapabilityProvider(runtime, actor, local) {
  return resolveActorCapabilityProvider(runtime, actor, local, actorCapabilityDomains.trading);
}

export function createActorTradingEffects(
  actor,
  provider,
  requiredCapabilities = capabilityProviderMetadata(provider)?.capabilities || tradingCapabilityNames,
) {
  requiredCapabilities = [...requiredCapabilities];
  if (
    !isCapabilityProvider(actor, provider, actorCapabilityDomains.trading) ||
    requiredCapabilities.some((name) => !isCapabilityProvider(actor, provider, null, name))
  )
    throw new TypeError(`Trading capability provider is not owned by actor: ${actor.id}`);
  for (const name of requiredCapabilities)
    if (typeof provider[name] !== 'function')
      throw new TypeError(`Missing actor trading capability: ${name}`);
  const effects = {};
  for (const name of requiredCapabilities) {
    if (name === 'settleAcquisitionSale' || name === 'purchaseMerchantItem')
      effects[name] = (item, price, npc) => provider[name](actor, item, price, npc);
    else effects[name] = (npc) => provider[name](actor, npc);
  }
  return effects;
}

export function isActorTradingCapabilityProvider(actor, provider, capability = null) {
  return isCapabilityProvider(actor, provider, actorCapabilityDomains.trading, capability);
}
