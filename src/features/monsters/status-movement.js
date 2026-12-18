import { getStatusContext, shouldTickActorStatusEffect } from '../player/actor-status-effect.js';

/** An entity remains shared; only the active status supplies its execution owner. */
function resolveMovementScope(status, createLocal) {
  const context = getStatusContext(status);
  if (!context) return createLocal();
  const ports = context.ports.monsterMovement;
  if (!ports || typeof ports !== 'object')
    throw new TypeError('Missing monster movement capabilities for owned status');
  return { actor: context.actor, ports };
}

function damageFromStatus(monster, status, amount, source, scope) {
  const { actor, ports } = scope;
  Reflect.apply(ports.effects.getDamage(actor, monster, status), monster, [amount(), source]);
  monster.受伤冻结回合剩余 = 0;
}

function fleeStatusOwner(monster, status, { actor, ports }) {
  const { effects } = ports;
  // Re-read the origin between x/y and between target recording/path selection, as before.
  monster.逃离目标 = {
    x: effects.getFearOrigin(actor, status, monster).x,
    y: effects.getFearOrigin(actor, status, monster).y,
  };
  const escape = Reflect.apply(effects.getEscapeTarget(actor, monster, status), monster, [
    effects.getFearOrigin(actor, status, monster).x,
    effects.getFearOrigin(actor, status, monster).y,
    monster.跟踪距离,
    actor,
  ]);
  monster.目标路径 = escape
    ? Reflect.apply(effects.getPath(actor, monster, status), monster, [escape.x, escape.y])
    : [];
}

/** Consume the movement-time status phase, not a full monster/world turn or a status tick. */
export function consumeMonsterMovementStatus(monster, status, movementRate, createLocal) {
  // Movement-time burning/poisoning is a separate native effect phase. A
  // paused source must not damage an otherwise visible monster after the
  // normal status tick has correctly paused.
  if (!shouldTickActorStatusEffect(status)) return { movementRate, stop: true };
  let scope;
  const resolveScope = () => (scope ??= resolveMovementScope(status, createLocal));
  switch (status?.类型) {
    // v1535 let a frozen monster in 严寒 weather fall through into fire damage and keep moving.
    case '冻结':
      return { movementRate, stop: true };
    case '火焰':
      damageFromStatus(monster, status, () => 3, '火焰', resolveScope());
      break;
    case '魅惑':
      movementRate = 1;
      break;
    case '缓慢':
      movementRate = 0.5;
      break;
    case '中毒':
      damageFromStatus(monster, status, () => status.强度 || 1, '中毒', resolveScope());
      break;
    case '恐惧':
      fleeStatusOwner(monster, status, resolveScope());
      break;
    case '牵制':
    case '眩晕':
      return { movementRate, stop: true };
    case '失明': {
      const { actor, ports } = resolveScope();
      Reflect.apply(ports.effects.getRandomMovement(actor, monster, status), monster, []);
      Reflect.apply(ports.effects.getHealthBar(actor, monster, status), monster, []);
      return { movementRate, stop: true };
    }
  }
  return { movementRate, stop: false };
}
