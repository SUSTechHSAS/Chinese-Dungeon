import { callItemWorkflowEffect, callItemWorkflowSelectedMethod } from '../items/workflow-scope.js';

// Standalone phase functions predate owned execution and keep their optional-scope API.
const unscoped = Object.freeze({ check() {} });
const targetsFor = (target) => (target === undefined ? [] : [target]);

/** Flat weapon ports and entity methods keep their original receiver and live lookup order. */
export function selectWeaponMethod(scope, receiver, name, target) {
  scope?.check(receiver);
  scope?.check(target);
  const selected = receiver[name];
  scope?.check(receiver);
  scope?.check(target);
  return selected;
}

/** Explicit world-actor scopes may exclude pets/allies during an area sweep. Legacy scopes don't. */
export function canWeaponAttackTarget(scope, target) {
  scope?.check();
  const select = scope?.ports?.canAttackTarget;
  scope?.check();
  return typeof select !== 'function' || invokeWeaponMethod(scope, scope.ports, select, [target]);
}

/** Area attacks must retain the weapon domain's damage-source attribution, when provided. */
export function selectWeaponTargetDamage(scope, target) {
  scope?.check(target);
  const select = scope?.ports?.getTargetDamage;
  scope?.check(target);
  return typeof select === 'function'
    ? invokeWeaponMethod(scope, scope.ports, select, [target], target)
    : selectWeaponMethod(scope, target, '受伤', target);
}

export function invokeWeaponMethod(scope, receiver, selected, args, target) {
  const builtin = receiver === scope?.item ? scope?.getBuiltinWeaponMethod?.(selected) : undefined;
  if (builtin)
    return callItemWorkflowSelectedMethod(scope, receiver, builtin, [scope, ...args], targetsFor(target));
  return callItemWorkflowSelectedMethod(scope ?? unscoped, receiver, selected, args, targetsFor(target));
}

export function callWeaponPort(scope, ports, name, args = [], target) {
  return invokeWeaponMethod(scope, ports, selectWeaponMethod(scope, ports, name, target), args, target);
}

export function invokeWeaponEffect(scope, selected, args = [], target) {
  return callItemWorkflowEffect(scope ?? unscoped, selected, args, targetsFor(target));
}

/** An effect constructor must be selected before its argument getters are evaluated. */
export function constructWeaponEffect(scope, Type, args, target) {
  scope?.check(target);
  const result = Reflect.construct(Type, args);
  scope?.check(target);
  return result;
}

export const constructWeaponStatus = constructWeaponEffect;

/** Preserve strict class-field writes even when the extracted phases are bundled as an IIFE. */
export function assignWeaponField(scope, receiver, name, value, target) {
  'use strict';
  scope?.check(receiver);
  scope?.check(target);
  receiver[name] = value;
  scope?.check(receiver);
  scope?.check(target);
}
