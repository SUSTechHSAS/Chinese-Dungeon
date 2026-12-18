import { isPlayerContext } from '../features/player/context.js';

export const actorCapabilityDomains = Object.freeze({
  inventory: 'inventory',
  crafting: 'inventory.crafting',
  combat: 'combat.damage',
  thief: 'combat.thief',
  dialogue: 'dialogue.presence',
  dialogueSession: 'dialogue.session',
  dialogueActions: 'dialogue.actions',
  dialogueWorld: 'dialogue.world',
  landing: 'world.landing',
  vision: 'world.vision',
  respawn: 'lifecycle.respawn',
  trading: 'trading',
  ui: 'ui',
});

const providerMetadata = new WeakMap();
const runtimeProviders = new WeakMap();
const runtimeSessions = new WeakMap();
const observedDirectories = new WeakSet();

function requireActor(actor, label) {
  if (!isPlayerContext(actor)) throw new TypeError(`${label} capability owner must be an explicit actor`);
}

function requireDomain(domain) {
  if (typeof domain !== 'string' || !domain.trim())
    throw new TypeError('Actor capability domain must be a non-empty string');
  return domain;
}

function capabilityList(names) {
  if (!Array.isArray(names) || names.length === 0)
    throw new TypeError('Actor capability names must be a non-empty array');
  for (const name of names)
    if (typeof name !== 'string' || !name.trim())
      throw new TypeError('Actor capability names must be non-empty strings');
  return [...new Set(names)];
}

function requireCapabilities(provider, names, label) {
  if (!provider || typeof provider !== 'object')
    throw new TypeError(`${label} capability provider is required`);
  for (const name of names) {
    if (typeof provider[name] !== 'function')
      throw new TypeError(`Missing actor ${label.toLowerCase()} capability: ${name}`);
  }
}

function requireRegisteredActor(runtime, actor, errorType = TypeError, message = null) {
  const directory = runtime?.players;
  if (!directory || !directory.has(actor?.id) || directory.require(actor.id) !== actor) {
    throw new errorType(message ?? `Actor is not registered in this runtime: ${actor?.id}`);
  }
}

function observeProviderLifetime(runtime) {
  const directory = runtime?.players;
  if (!directory || typeof directory.onRemove !== 'function' || observedDirectories.has(directory)) return;
  observedDirectories.add(directory);
  directory.onRemove((actor) => {
    if (runtime.players !== directory) return;
    runtimeProviders.get(runtime)?.delete(actor);
    runtimeSessions.get(runtime)?.delete(actor);
  });
}

/** Build an immutable domain provider whose owner is recorded outside its public shape. */
export function createCapabilityProvider(
  actor,
  {
    domain,
    label = 'Actor',
    capabilities,
    requiredCapabilities = Object.keys(capabilities ?? {}),
    availableCapabilities = requiredCapabilities,
  },
) {
  requireActor(actor, label);
  requireDomain(domain);
  const required = capabilityList(requiredCapabilities);
  const available = capabilityList(availableCapabilities);
  const availableSet = new Set(available);
  const missingDeclared = required.filter((name) => !availableSet.has(name));
  if (missingDeclared.length)
    throw new TypeError(
      `Declared actor ${label.toLowerCase()} capabilities are unavailable: ${missingDeclared.join(', ')}`,
    );
  requireCapabilities(capabilities, required, label);
  const provider = { ...capabilities };
  providerMetadata.set(provider, {
    actor,
    domain,
    label,
    availableCapabilities: Object.freeze(available),
    availableSet,
  });
  return Object.freeze(provider);
}

export function isCapabilityProvider(actor, provider, domain = null, capability = null) {
  const metadata = providerMetadata.get(provider);
  if (!metadata || metadata.actor !== actor) return false;
  if (domain != null && metadata.domain !== domain) return false;
  return capability == null || metadata.availableSet.has(capability);
}

export function capabilityProviderMetadata(provider) {
  const metadata = providerMetadata.get(provider);
  return metadata
    ? Object.freeze({
        actor: metadata.actor,
        domain: metadata.domain,
        label: metadata.label,
        capabilities: metadata.availableCapabilities,
      })
    : null;
}

/** Register one provider per actor and capability domain. Registration never infers an actor. */
export function registerCapabilityProvider(runtime, actor, provider, expectedDomain = null) {
  const metadata = providerMetadata.get(provider);
  const label = metadata?.label ?? 'Actor';
  requireActor(actor, label);
  if (!metadata) throw new TypeError(`${label} capability provider is required`);
  if (metadata.actor !== actor)
    throw new TypeError(`${label} capability provider is not owned by actor: ${actor.id}`);
  if (expectedDomain != null && metadata.domain !== expectedDomain)
    throw new TypeError(
      `Actor capability provider domain mismatch: expected ${expectedDomain}, got ${metadata.domain}`,
    );
  requireCapabilities(provider, metadata.availableCapabilities, label);
  requireRegisteredActor(runtime, actor);
  if (actor === runtime.players.local)
    throw new TypeError(`Local actor ${actor.id} uses local application adapters, not capability providers`);
  observeProviderLifetime(runtime);
  let byDomain = runtimeProviders.get(runtime);
  if (!byDomain) runtimeProviders.set(runtime, (byDomain = new WeakMap()));
  let providers = byDomain.get(actor);
  if (!providers) byDomain.set(actor, (providers = new Map()));
  if (providers.has(metadata.domain)) throw new Error(`${label} capability already registered: ${actor.id}`);
  providers.set(metadata.domain, provider);
  return provider;
}

export function unregisterCapabilityProvider(runtime, actor, domain) {
  requireActor(actor, 'Actor');
  const resolvedDomain = requireDomain(domain);
  const byDomain = runtimeProviders.get(runtime);
  const providers = byDomain?.get(actor);
  if (!providers) return false;
  const removed = providers.delete(resolvedDomain);
  if (!providers.size) byDomain.delete(actor);
  return removed;
}

export function clearCapabilityProviders(runtime, actor) {
  requireActor(actor, 'Actor');
  return runtimeProviders.get(runtime)?.delete(actor) ?? false;
}

export function getCapabilityProvider(runtime, actor, domain) {
  return runtimeProviders.get(runtime)?.get(actor)?.get(domain) ?? null;
}

export function getActorCapabilityProviders(runtime, actor) {
  return Object.freeze(Object.fromEntries(runtimeProviders.get(runtime)?.get(actor) ?? []));
}

export function resolveActorCapabilityProvider(runtime, actor, local, domain) {
  if (actor === local || !isPlayerContext(actor)) return null;
  try {
    return getActorSession(runtime, actor, local).provider(domain);
  } catch {
    return null;
  }
}

/** Bind a provider to the explicit actor expected by feature-level effect ports. */
export function bindCapabilityProvider(actor, provider, domain, requiredCapabilities = null) {
  const metadata = providerMetadata.get(provider);
  const label = metadata?.label ?? 'Actor';
  requireActor(actor, label);
  if (!metadata || metadata.actor !== actor || (domain != null && metadata.domain !== domain))
    throw new TypeError(`${label} capability provider is not owned by actor: ${actor.id}`);
  const names = requiredCapabilities
    ? capabilityList(requiredCapabilities)
    : [...metadata.availableCapabilities];
  if (names.some((name) => !metadata.availableSet.has(name)))
    throw new TypeError(`Missing actor ${label.toLowerCase()} capability`);
  requireCapabilities(provider, names, label);
  return Object.freeze(
    Object.fromEntries(names.map((name) => [name, (...args) => provider[name](actor, ...args)])),
  );
}

export class LocalSession {
  constructor(runtime, actor) {
    this.runtime = runtime;
    this.actor = actor;
  }

  get kind() {
    return 'local';
  }

  provider() {
    return null;
  }

  requireProvider(domain) {
    throw new Error(`Local actor ${this.actor.id} uses local application adapters, not ${domain} provider`);
  }
}

export class RemoteSession {
  constructor(runtime, actor) {
    this.runtime = runtime;
    this.actor = actor;
  }

  get kind() {
    return 'remote';
  }

  provider(domain) {
    return getCapabilityProvider(this.runtime, this.actor, requireDomain(domain));
  }

  requireProvider(domain) {
    const provider = this.provider(domain);
    if (!provider) throw new Error(`Remote actor ${this.actor.id} is missing ${domain} capability provider`);
    return provider;
  }
}

/** Resolve exactly one local or remote session for a directory-owned actor. */
export function getActorSession(runtime, actor, local) {
  if (!isPlayerContext(actor)) throw new TypeError('Actor session requires an explicit actor context');
  requireRegisteredActor(runtime, actor);
  if (runtime.players.local !== local)
    throw new TypeError('Actor session local reference must be this runtime local actor');
  const sessionKey = actor === local ? 'local' : 'remote';
  let byActor = runtimeSessions.get(runtime);
  if (!byActor) runtimeSessions.set(runtime, (byActor = new WeakMap()));
  let entry = byActor.get(actor);
  if (entry?.sessionKey !== sessionKey) {
    entry = {
      sessionKey,
      session: Object.freeze(
        actor === local ? new LocalSession(runtime, actor) : new RemoteSession(runtime, actor),
      ),
    };
    byActor.set(actor, entry);
  }
  return entry.session;
}
