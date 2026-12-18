import { isPlayerContext } from '../player/context.js';

/**
 * Actor-scoped fusion dispatch. The fusion rules keep their legacy ordering and receiver;
 * this module only makes the executing actor and capability boundary explicit.
 */
export const fusionOperationNames = Object.freeze([
  'addToFusion',
  'removeFromFusion',
  'executeFusion',
  'clearFusion',
  'checkFusionRecipe',
  'updateFusionWindow',
]);

function assertActor(actor) {
  if (!isPlayerContext(actor)) throw new TypeError('Fusion actor must be an explicit player context');
}

function assertCapabilities(capabilities, operation) {
  if (!capabilities || typeof capabilities !== 'object')
    throw new TypeError('Fusion capabilities are required');
  if (!fusionOperationNames.includes(operation))
    throw new TypeError('Unknown fusion operation: ' + String(operation));
  if (typeof capabilities[operation] !== 'function')
    throw new TypeError('Missing fusion capability: ' + operation);
}

/** Dispatch exactly one operation; providers receive the selected actor first. */
export function dispatchFusionOperation(actor, operation, capabilities, ...args) {
  assertActor(actor);
  assertCapabilities(capabilities, operation);
  return Reflect.apply(capabilities[operation], undefined, [actor, ...args]);
}

export const addFusionItem = (actor, capabilities, item, startElement) =>
  dispatchFusionOperation(actor, 'addToFusion', capabilities, item, startElement);
export const removeFusionItem = (actor, capabilities, index) =>
  dispatchFusionOperation(actor, 'removeFromFusion', capabilities, index);
export const executeFusion = (actor, capabilities) =>
  dispatchFusionOperation(actor, 'executeFusion', capabilities);
export const clearFusion = (actor, capabilities) =>
  dispatchFusionOperation(actor, 'clearFusion', capabilities);
export const checkFusionRecipe = (actor, capabilities) =>
  dispatchFusionOperation(actor, 'checkFusionRecipe', capabilities);
export const updateFusionWindow = (actor, capabilities) =>
  dispatchFusionOperation(actor, 'updateFusionWindow', capabilities);
