import { commitGiantFootprintPosition } from './giant-spatial.js';
import { clearMonsterEffects } from './roster.js';

function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Giant actor does not match ports');
}

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

export function damageGiant(actor, monster, amount, source, ports) {
  assertActor(actor, ports);
  const target = invoke(ports.effects.getSkillTarget, actor, [monster]);
  const sourceActor = ports.targeting?.resolveBodySource?.(actor, source) ?? null;
  if (monster.当前生命值 <= 0) return;

  monster.当前生命值 -= amount;
  if (ports.data.chineseMode) invoke(ports.effects.getHitAnimation, actor, [monster]);
  if (monster.当前生命值 <= 0) {
    invoke(ports.effects.getRestoreBackground, actor, [monster]);
    ports.world.monsters = ports.world.monsters.filter(
      (entry) => entry !== monster && entry.主体 !== monster,
    );
    for (const part of [monster, ...monster.部位列表])
      clearMonsterEffects(part, ports.world.monsterStatuses, ports.world.monsterAnimations);
    return;
  }

  let shouldKnockback = false;
  let sourcePosition = null;
  if (
    source === '玩家' ||
    sourceActor ||
    source instanceof ports.types.weapon ||
    (source instanceof ports.types.monster && source !== monster)
  ) {
    shouldKnockback = true;
    const origin = sourceActor?.position ?? source;
    const x = origin?.x ?? target?.position.x,
      y = origin?.y ?? target?.position.y;
    sourcePosition = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    monster.受伤冻结回合剩余 = monster.受伤冻结回合;
  }

  if (shouldKnockback && sourcePosition) {
    const directionX = monster.x - sourcePosition.x;
    const directionY = monster.y - sourcePosition.y;
    let dx = 0;
    let dy = 0;
    if (Math.abs(directionX) > Math.abs(directionY)) dx = Math.sign(directionX);
    else dy = Math.sign(directionY);
    if (dx === 0 && dy === 0 && (directionX !== 0 || directionY !== 0)) {
      dx = Math.sign(directionX);
      dy = Math.sign(directionY);
      if (Math.abs(directionX) > Math.abs(directionY)) dy = 0;
      else dx = 0;
    }

    if (dx !== 0 || dy !== 0) {
      const destination = invoke(ports.effects.getKnockbackPosition, actor, [
        monster,
        monster.x,
        monster.y,
        dx,
        dy,
        1,
      ]);
      if (destination.x !== monster.x || destination.y !== monster.y) {
        const oldX = monster.x;
        const oldY = monster.y;
        invoke(ports.effects.getRestoreBackground, actor, [monster]);
        invoke(ports.effects.getSaveFootprint, actor, [monster, destination.x, destination.y]);
        monster.x = destination.x;
        monster.y = destination.y;
        commitGiantFootprintPosition(actor, monster, oldX, oldY, ports);
      }
    }
  }
  invoke(ports.effects.getHealthBar, actor, [monster]);
}

export function damageGiantPart(actor, part, amount, source, ports) {
  assertActor(actor, ports);
  if (part.主体) part.主体.受伤(amount, source);
}

export function applyEffectToGiantPart(actor, part, effect, ports) {
  assertActor(actor, ports);
  if (!part.主体) return false;
  const existing = ports.world.monsterStatuses.get(part.主体);
  if (existing && existing.类型 === effect.类型) {
    existing.剩余回合 = Math.max(existing.剩余回合, effect.剩余回合);
    existing.强度 = Math.min(5, (existing.强度 || 1) + (effect.强度 || 1));
  } else {
    const Status = ports.effects.getStatusEffectType(actor);
    new Status(
      effect.类型,
      effect.颜色,
      effect.图标,
      effect.持续时间,
      effect.剩余回合,
      effect.来源,
      part.主体,
      effect.强度,
    );
  }
  return true;
}
