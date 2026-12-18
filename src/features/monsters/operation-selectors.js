import { damageMonster } from './damage.js';
import { findMonsterEscape, findMonsterPath } from './navigation.js';

/**
 * Compose reviewed base operations into weapon/status ports without assigning an owner to a monster.
 * `methods` contains the exact migrated legacy methods. A special override needs its own adapter;
 * silently replacing it with the base algorithm would discard subclass behavior.
 */
export function createMonsterOperationSelectors(methods, domains) {
  const reviewed = {
    受伤: methods.受伤,
    选择逃离目标: methods.选择逃离目标,
    计算路径: methods.计算路径,
  };
  function checkMethod(target, name) {
    const selected = target[name];
    if (typeof selected !== 'function' || selected !== reviewed[name])
      throw new TypeError(`Monster method requires an explicit adapter: ${name}`);
  }
  function checkReceiver(receiver, target) {
    if (receiver !== target) throw new TypeError('Monster operation receiver does not match selection');
  }
  return {
    getDamage(actor, target) {
      checkMethod(target, '受伤');
      return function (amount, source = null) {
        checkReceiver(this, target);
        return damageMonster(actor, target, amount, source, domains.damage);
      };
    },
    getEscapeTarget(actor, target) {
      checkMethod(target, '选择逃离目标');
      return function (targetX, targetY, range = 10) {
        checkReceiver(this, target);
        return findMonsterEscape(actor, target, targetX, targetY, range, domains.navigation);
      };
    },
    getPath(actor, target) {
      checkMethod(target, '计算路径');
      return function (targetX, targetY) {
        checkReceiver(this, target);
        return findMonsterPath(actor, target, targetX, targetY, domains.navigation);
      };
    },
  };
}
