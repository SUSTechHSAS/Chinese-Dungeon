import { copyItemContext } from '../items/ownership.js';
import { createItemWorkflowScope } from '../items/workflow-scope.js';
export {
  callItemWorkflowEffect as callEnchantmentEffect,
  callItemWorkflowMethod as callEnchantmentMethod,
} from '../items/workflow-scope.js';

const parentScopes = new WeakMap();

/** A dialog keeps its original binding lifetime, including an initially unbound lifetime. */
export function createEnchantmentScope(item, context, expectedOwner) {
  return createItemWorkflowScope(item, context, expectedOwner, {
    checkDependencies: () => parentScopes.get(item)?.check(),
    ownershipError: 'Enchantment workflow ownership changed',
  });
}

/** Temporary workflows inherit domains, but their parent dependency is not transferable. */
export function linkEnchantmentScope(parentScope, temporary) {
  parentScope.check(temporary);
  if (!temporary || typeof temporary !== 'object') {
    throw new TypeError('Temporary enchantment item must be an object');
  }
  const previous = parentScopes.get(temporary);
  if (previous && previous !== parentScope) {
    throw new TypeError('Enchantment workflow parent cannot change');
  }
  for (let current = parentScope; current; current = parentScopes.get(current.item)) {
    if (current.item === temporary) throw new TypeError('Enchantment workflow dependency cannot be cyclic');
  }
  copyItemContext(parentScope.item, temporary);
  parentScopes.set(temporary, parentScope);
  return temporary;
}
