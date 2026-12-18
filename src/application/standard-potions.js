import { isPlayerContext } from '../features/player/context.js';
import { isWorldActor } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import {
  applyPotionToEntity,
  collectPotion,
  potionEffects,
  usePotion,
} from '../features/items/potion-actions.js';
import {
  applyStandardPotionEffect,
  applyStandardPotionToEntity,
  drinkHarmfulPotion,
  removeStandardPotionEffect,
} from '../features/items/standard-potions.js';
import { resolvePotionContext } from './potion-context.js';

export const id = 'application/standard-potions';

function scopeFor(runtime, item, actor) {
  return resolvePotionContext(runtime, item, actor);
}

function normalizeActorArgument(item, actor) {
  if (actor == null || isPlayerContext(actor)) return actor;
  // The generic actor-item pipeline still supplies target/path/position to
  // legacy zero-argument potion overrides. A bound item already carries its
  // owner; an unbound legacy item must retain the runtime-local fallback.
  if (getItemOwner(item)) return null;
  return null;
}

function invokeBaseUse(runtime, item) {
  return Reflect.apply(runtime.types.物品.prototype.使用, item, []);
}

function invokeBasePotionUse(runtime, item, actor) {
  return Reflect.apply(runtime.types.药水类.prototype.使用, item, actor == null ? [] : [actor]);
}

function invokeBaseRemove(runtime, item, actor) {
  return Reflect.apply(runtime.types.药水类.prototype.移除效果, item, actor == null ? [] : [actor]);
}

function parseTargetInvocation(first, second, third, fourth) {
  if (isPlayerContext(first)) {
    return {
      actor: first,
      target: second === undefined ? first : second,
      strength: third,
      duration: fourth,
    };
  }
  return { actor: fourth ?? null, target: first, strength: second, duration: third };
}

export function useStandardPotionForRuntime(runtime, item, actor = null, useBase = null) {
  const selectedActor = normalizeActorArgument(item, actor);
  const scope = scopeFor(runtime, item, selectedActor);
  return usePotion(item, scope, () => (useBase ? useBase(selectedActor) : invokeBaseUse(runtime, item)));
}

export function useHarmfulStandardPotionForRuntime(runtime, item, actor, message, useBase = null) {
  const selectedActor = normalizeActorArgument(item, actor);
  const scope = scopeFor(runtime, item, selectedActor);
  return drinkHarmfulPotion(
    item,
    () => (useBase ? useBase(selectedActor) : invokeBasePotionUse(runtime, item, selectedActor)),
    potionEffects(scope),
    message,
  );
}

export function applyStandardPotionEffectForRuntime(runtime, item, actor, kind) {
  return applyStandardPotionEffect(kind, item, scopeFor(runtime, item, actor));
}

export function removeStandardPotionEffectForRuntime(runtime, item, actor, kind, removeBase = null) {
  const selectedActor = normalizeActorArgument(item, actor);
  const scope = scopeFor(runtime, item, selectedActor);
  return removeStandardPotionEffect(kind, item, scope, () =>
    removeBase ? removeBase(selectedActor) : invokeBaseRemove(runtime, item, selectedActor),
  );
}

export function applyStandardPotionToEntityForRuntime(runtime, item, kind, ...args) {
  const applyBase = typeof args.at(-1) === 'function' ? args.pop() : null;
  const [first, second, third, fourth] = args;
  const invocation = parseTargetInvocation(first, second, third, fourth);
  const scope = scopeFor(runtime, item, invocation.actor);
  return applyStandardPotionToEntity(
    kind,
    item,
    scope.actor,
    invocation.target,
    invocation.strength,
    invocation.duration,
    scope,
    (target, strength, duration) =>
      applyBase
        ? applyBase(target, strength, duration, invocation.actor)
        : Reflect.apply(runtime.types.药水类.prototype.对实体生效, item, [
            target,
            strength,
            duration,
            invocation.actor,
          ]),
  );
}

export function applyPotionToEntityForRuntime(runtime, item, first, second, third, fourth) {
  const invocation = parseTargetInvocation(first, second, third, fourth);
  const scope = scopeFor(runtime, item, invocation.actor);
  return applyPotionToEntity(item, invocation.target, invocation.strength, invocation.duration, scope);
}

export function collectPotionForRuntime(runtime, item, entrant, actor, collectBase) {
  // Picking up only reads the potion types; another player's body uses the shared scope.
  const scopeActor = entrant === '玩家' && isWorldActor(runtime, actor) ? null : actor;
  return collectPotion(item, entrant, scopeFor(runtime, item, scopeActor), collectBase);
}

export function getPotionColorForRuntime(runtime, item, actor = null) {
  const scope = scopeFor(runtime, item, actor);
  return scope.ports.data.effectColors[item.颜色索引] || '#FFFFFF';
}
