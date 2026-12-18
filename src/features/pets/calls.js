import { assertPetItemOwner as assertItemOwner } from './execution-check.js';

/** Shared pet callback boundary; callers select methods/arguments once, in legacy order. */
export function callPetEntity(actor, pet, receiver, method, args) {
  assertItemOwner(actor, pet);
  assertItemOwner(actor, receiver);
  const result = Reflect.apply(method, receiver, args);
  assertItemOwner(actor, receiver);
  assertItemOwner(actor, pet);
  return result;
}

export function callPetEffect(actor, pet, effect, args = []) {
  assertItemOwner(actor, pet);
  const result = Reflect.apply(effect, undefined, args);
  assertItemOwner(actor, pet);
  return result;
}

/** The legacy status constructor's seventh argument is its entity target. */
export function constructPetStatus(actor, pet, Status, args) {
  const target = args[6];
  assertItemOwner(actor, pet);
  assertItemOwner(actor, target);
  const result = Reflect.construct(Status, args);
  assertItemOwner(actor, target);
  assertItemOwner(actor, pet);
  return result;
}
