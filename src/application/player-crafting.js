import { dispatchFusionOperation } from '../features/crafting/actor-fusion.js';
import {
  createActorCraftingEffects,
  resolveCraftingCapabilityProvider,
  craftingCapabilityNames,
} from './player-crafting-selectors.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();
// Actor-scoped implementations are installed by a feature's composition
// adapter before command facades are exposed.  They let local UI/commands
// carry the selected actor all the way into the rule without changing the
// legacy public function signatures.
const actorImplementations = new WeakMap();
// installGameCommands replaces the three public legacy fusion bindings with
// command facades. Keep the implementation that existed at composition time
// so the local compatibility adapter never calls its own facade recursively.
const registeredLegacyFusionImplementations = new WeakMap();
const legacyFusionRules = Object.freeze({
  addToFusion: '添加到融合区',
  removeFromFusion: '从融合区移除',
  executeFusion: '执行融合',
  clearFusion: '清空融合区',
  checkFusionRecipe: '检查融合配方',
  updateFusionWindow: '更新融合窗口',
});

function getLocalCraftingCapabilities(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const capabilities = {};
    for (const [operation, ruleName] of Object.entries(legacyFusionRules)) {
      capabilities[operation] = (selectedActor, ...args) => {
        if (selectedActor !== actor) throw new TypeError('Local crafting adapter received a foreign actor');
        const actorRules = actorImplementations.get(runtime);
        const actorImplementation = actorRules?.get(operation);
        if (actorImplementation) return actorImplementation(selectedActor, ...args);
        const registered = registeredLegacyFusionImplementations.get(runtime);
        const rule = registered?.get(operation) ?? runtime.rules?.fusion?.[ruleName];
        if (typeof rule !== 'function') throw new Error('Missing local fusion rule: ' + ruleName);
        return Reflect.apply(rule, void 0, args);
      };
    }
    localPorts.set(runtime, { actor, capabilities });
  }
  return localPorts.get(runtime);
}

/** Register an actor-aware local implementation without replacing its legacy binding. */
export function registerActorCraftingImplementation(runtime, operation, implementation) {
  if (!Object.hasOwn(legacyFusionRules, operation))
    throw new TypeError('Unknown local crafting operation: ' + String(operation));
  if (typeof implementation !== 'function')
    throw new TypeError('Actor crafting implementation must be a function');
  let implementations = actorImplementations.get(runtime);
  if (!implementations) {
    implementations = new Map();
    actorImplementations.set(runtime, implementations);
  }
  if (implementations.has(operation))
    throw new Error('Actor crafting implementation already registered: ' + operation);
  implementations.set(operation, implementation);
  return implementation;
}

/** Register raw legacy implementations before command facades are installed. */
export function registerLocalCraftingImplementation(runtime, operation, implementation) {
  if (!Object.hasOwn(legacyFusionRules, operation))
    throw new TypeError('Unknown local crafting operation: ' + String(operation));
  if (typeof implementation !== 'function')
    throw new TypeError('Local crafting implementation must be a function');
  let implementations = registeredLegacyFusionImplementations.get(runtime);
  if (!implementations) {
    implementations = new Map();
    registeredLegacyFusionImplementations.set(runtime, implementations);
  }
  implementations.set(operation, implementation);
  // A runtime may install commands only once, but an adapter can have been
  // created by a lightweight caller before that point; it reads this map at
  // invocation time, so no stale function cache is introduced.
  return implementation;
}

/** Invoke the pre-command legacy rule without recursing through its command facade. */
export function callLocalCraftingImplementation(runtime, operation, ...args) {
  const ruleName = legacyFusionRules[operation];
  if (!ruleName) throw new TypeError('Unknown local crafting operation: ' + String(operation));
  const implementation = registeredLegacyFusionImplementations.get(runtime)?.get(operation);
  const rule = implementation ?? runtime.rules?.fusion?.[ruleName];
  if (typeof rule !== 'function') throw new Error('Missing local fusion rule: ' + ruleName);
  return Reflect.apply(rule, void 0, args);
}

export function hasLocalCraftingRules(runtime) {
  return Object.values(legacyFusionRules).every(
    (name) => typeof runtime?.rules?.fusion?.[name] === 'function',
  );
}

export function hasActorCraftingImplementation(runtime, operation) {
  return (
    typeof operation === 'string' && typeof actorImplementations.get(runtime)?.get(operation) === 'function'
  );
}

/** Local compatibility entry: actor is selected explicitly before legacy rules are called. */
export function runLocalCraftingOperation(runtime, operation, ...args) {
  const { actor, capabilities } = getLocalCraftingCapabilities(runtime);
  return dispatchFusionOperation(actor, operation, capabilities, ...args);
}

/**
 * Run one crafting operation for an explicit actor. Non-local actors require a registered
 * capability provider; there is deliberately no fallback to local inventory or DOM state.
 */
export function runActorCraftingOperation(runtime, actor, operation, ...args) {
  const local = getLocalActor(runtime);
  if (actor === local) return runLocalCraftingOperation(runtime, operation, ...args);
  const provider = resolveCraftingCapabilityProvider(runtime, actor, local);
  if (!provider) {
    runtime.platform?.console?.warn?.('融合操作拒绝未装配的 actor capability: ' + String(actor?.id));
    return false;
  }
  try {
    const effects = createActorCraftingEffects(actor, provider, [operation]);
    // The selector adapter already binds the explicit actor to the provider.
    // Calling it directly avoids dispatching that actor a second time.
    return effects[operation](...args);
  } catch (error) {
    runtime.platform?.console?.warn?.('融合操作拒绝 actor capability: ' + String(error?.message || error));
    return false;
  }
}

export function runCraftingOperation(runtime, actor, operation, ...args) {
  if (actor == null) throw new TypeError('Crafting operation requires an explicit actor');
  return runActorCraftingOperation(runtime, actor, operation, ...args);
}

export const addActorFusionItem = (runtime, actor, item, startElement) =>
  runCraftingOperation(runtime, actor, 'addToFusion', item, startElement);
export const removeActorFusionItem = (runtime, actor, index) =>
  runCraftingOperation(runtime, actor, 'removeFromFusion', index);
export const executeActorFusion = (runtime, actor) => runCraftingOperation(runtime, actor, 'executeFusion');
export const clearActorFusion = (runtime, actor) => runCraftingOperation(runtime, actor, 'clearFusion');
export const checkActorFusionRecipe = (runtime, actor) =>
  runCraftingOperation(runtime, actor, 'checkFusionRecipe');
export const updateActorFusionWindow = (runtime, actor) =>
  runCraftingOperation(runtime, actor, 'updateFusionWindow');

export { craftingCapabilityNames };
