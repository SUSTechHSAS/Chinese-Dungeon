import { assertItemOwner, getItemOwner } from './ownership.js';

// A native call may be made on behalf of a longer-lived world entity (for example a pet).
// Capture that execution guard in newly-created scopes, without storing it on item/save data.
const executionChecks = new WeakMap();

export function getItemWorkflowCheck(item) {
  return executionChecks.get(item);
}

export function withItemWorkflowCheck(item, check, run) {
  const previous = executionChecks.get(item);
  const combined = previous
    ? () => {
        previous();
        check();
      }
    : check;
  if (previous) {
    combined.current = () => previous.current?.() !== false && check.current?.() !== false;
    combined.isExpired = (error) => previous.isExpired?.(error) === true || check.isExpired?.(error) === true;
  }
  combined();
  executionChecks.set(item, combined);
  try {
    const result = run();
    combined();
    return result;
  } finally {
    if (previous) executionChecks.set(item, previous);
    else executionChecks.delete(item);
  }
}

/** Deferred item operations retain their original binding lifetime, including unbound items. */
export function createItemWorkflowScope(
  item,
  { actor, ports },
  expectedOwner,
  { checkDependencies, ownershipError = 'Item workflow ownership changed' } = {},
) {
  const executionCheck = executionChecks.get(item);
  const scope = {
    item,
    actor,
    ports,
    check(target) {
      if (getItemOwner(item) !== expectedOwner) throw new TypeError(ownershipError);
      assertItemOwner(actor, item);
      checkDependencies?.();
      executionCheck?.();
      if (target !== undefined) assertItemOwner(actor, target);
    },
  };
  scope.check();
  return Object.freeze(scope);
}

/** Keep already-observed entities checked across later callbacks without re-reading their getters. */
export function createObservedItemWorkflowScope(scope, initialTargets = []) {
  const observed = new Set(initialTargets);
  const checked = {
    ...scope,
    check(target) {
      scope.check(target);
      for (const seen of observed) scope.check(seen);
    },
    observe(target) {
      observed.add(target);
      checked.check(target);
      return target;
    },
  };
  checked.check();
  return Object.freeze(checked);
}

function checkWorkflowCall(scope, receiver, targets) {
  scope.check(receiver);
  for (const target of targets) scope.check(target);
}

export function callItemWorkflowEffect(scope, selectedFn, args = [], targets = []) {
  return callItemWorkflowSelectedMethod(scope, undefined, selectedFn, args, targets);
}

/** Validate selection before the caller evaluates later, possibly effectful argument getters. */
export function selectItemWorkflowEffect(scope, name, targets = []) {
  checkWorkflowCall(scope, undefined, targets);
  const effects = scope.ports.effects;
  const selector = effects[name];
  checkWorkflowCall(scope, undefined, targets);
  const selectedFn = Reflect.apply(selector, effects, [scope.actor]);
  checkWorkflowCall(scope, undefined, targets);
  return selectedFn;
}

export function selectItemWorkflowMethod(scope, receiver, name, targets = []) {
  checkWorkflowCall(scope, receiver, targets);
  const effects = scope.ports.effects;
  const selector = effects.getMethod;
  checkWorkflowCall(scope, receiver, targets);
  const selectedFn = Reflect.apply(selector, effects, [scope.actor, receiver, name]);
  checkWorkflowCall(scope, receiver, targets);
  return selectedFn;
}

export function callItemWorkflowMethod(scope, receiver, name, args = [], targets = []) {
  const selectedFn = selectItemWorkflowMethod(scope, receiver, name, targets);
  return callItemWorkflowSelectedMethod(scope, receiver, selectedFn, args, targets);
}

/** Use when the original method must be selected before evaluating argument getters. */
export function callItemWorkflowSelectedMethod(scope, receiver, selectedFn, args = [], targets = []) {
  checkWorkflowCall(scope, receiver, targets);
  const result = Reflect.apply(selectedFn, receiver, args);
  checkWorkflowCall(scope, receiver, targets);
  return result;
}
