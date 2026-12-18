import { assertItemOwner } from '../items/ownership.js';

// Optional execution checks belong to admitted live pets, not to serialized fields or IDs.
// Legacy/local pets perform precisely the existing ownership check, with no extra field reads.
const checks = new WeakMap();

export function registerPetExecutionCheck(pet, check) {
  checks.set(pet, check);
  return () => {
    if (checks.get(pet) === check) checks.delete(pet);
  };
}

export function assertPetItemOwner(actor, item) {
  assertItemOwner(actor, item);
  checks.get(item)?.(actor);
  return item;
}
