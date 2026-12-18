import { settleMonsterDeath } from './damage-death.js';
import { knockBackDamagedMonster } from './damage-knockback.js';

function prepareMonsterDamage(actor, monster, amount, source, { world, effects }) {
  if (
    (source === '火焰' || source === '岩浆') &&
    (monster.永久增益.some((buff) => buff.类型 === '永久抗火') ||
      world.monsterStatuses.get(monster)?.类型 === '抗火')
  )
    return { immune: true, amount };
  if (source === '中毒' && monster?.永久增益?.some((buff) => buff.类型 === '永久抗毒')) amount *= 0.1;
  if (
    world.monsterStatuses.get(monster)?.类型 === '冻结' &&
    monster?.永久增益?.some((buff) => buff.类型 === '永久解冻')
  ) {
    const status = world.monsterStatuses.get(monster);
    Reflect.apply(effects.getRemoveStatus(actor, status), status, []);
  }
  return { immune: false, amount };
}

function resolveDamageSource(actor, source, { types, bodies, settings }, credit) {
  const hit = { knockback: false, origin: null };
  const localIsObserver = settings?.localIsObserver === true;
  hit.fromPlayer =
    !localIsObserver &&
    (source === '玩家' || (source?.x === actor.position.x && source?.y === actor.position.y));
  // Positional fallback for player sources; pet identity is resolved below.
  hit.attacker = hit.fromPlayer ? actor : null;
  // The observer is not in `bodies`, so a single remote player still needs resolution.
  const players = !hit.fromPlayer && source && typeof source === 'object' && bodies ? bodies() : null;
  if (players && players.length > (localIsObserver ? 0 : 1)) {
    hit.attacker =
      players.find((body) => source.x === body.position.x && source.y === body.position.y) ?? null;
    hit.fromPlayer = hit.attacker !== null;
  }
  hit.fromPet = source instanceof types.pet;
  hit.pet = hit.fromPet ? source : null;
  if (source instanceof types.weapon) {
    if ((credit ?? actor).activePets.some((pet) => pet?.自定义数据.get('装备')?.武器 === source)) {
      hit.fromPet = true;
      hit.pet = (credit ?? actor).activePets.find((pet) => pet?.自定义数据.get('装备')?.武器 === source);
      if (credit) hit.fromPlayer = false;
    } else hit.fromPlayer = true;
  }
  // A pet (including its equipped weapon) never becomes a player melee hit merely by
  // sharing a player's cell. Keep its real source coordinates for the original knockback.
  if (hit.fromPet) {
    hit.fromPlayer = false;
    hit.attacker = null;
  }
  return hit;
}

function reactToMonsterDamage(actor, monster, amount, source, hit, { types, settings, effects }) {
  if (hit.fromPlayer) {
    const attacker = hit.attacker ?? actor;
    hit.knockback = true;
    hit.origin = { x: attacker.position.x, y: attacker.position.y };
    monster.受伤冻结回合剩余 = monster.受伤冻结回合;
    if (attacker === actor) {
      if (actor.attributes.怪物反伤) effects.getDamageActor(actor).call(void 0, 1, '诅咒反伤');
    } else if (attacker.attributes.怪物反伤)
      effects.getDamageActor(actor).call(void 0, 1, '诅咒反伤', attacker);
    Reflect.apply(effects.getTriggerSkill(actor, monster), monster, [
      '受伤时',
      { 来源: source, 伤害: amount },
    ]);
  } else if (hit.fromPet) {
    hit.knockback = true;
    // A pet weapon keeps its own coordinates here, not those of its matched pet.
    hit.origin = { x: source?.x, y: source?.y };
    monster.受伤冻结回合剩余 = monster.受伤冻结回合;
    Reflect.apply(effects.getTriggerSkill(actor, monster), monster, [
      '受伤时',
      { 来源: source, 伤害: amount },
    ]);
  } else if (source instanceof types.monster && source !== monster) {
    hit.knockback = true;
    hit.origin = { x: source?.x, y: source?.y };
    if (!(source instanceof types.archmage)) monster.仇恨 = source;
  }
  if (monster instanceof types.centipede || monster instanceof types.centipedePart) hit.knockback = false;
  if (settings.chineseMode) Reflect.apply(effects.getHitAnimation(actor, monster), monster, []);
}

/** One explicit damage operation on a shared monster; no binding or ambient player replacement. */
export function damageMonster(actor, monster, amount, source, ports) {
  const credit = ports.effects.getDamageCredit?.(monster, source);
  const prepared = prepareMonsterDamage(actor, monster, amount, source, ports);
  if (prepared.immune) return;
  amount = prepared.amount;
  if (monster.当前生命值 > 0) {
    monster.当前生命值 -= amount;
    const audio = ports.effects.getAudio(actor);
    Reflect.apply(ports.effects.getPlayAudio(actor, audio), audio, ['怪物受伤']);
    if (amount > 0)
      ports.effects
        .getFloatingText(actor)
        .call(void 0, `-${amount.toFixed(0)}`, monster.x, monster.y, '#ffffff');
    const hit = resolveDamageSource(actor, source, ports, credit);
    if (credit) {
      hit.creditActor = credit;
      if (hit.fromPlayer) hit.attacker = credit;
    }
    reactToMonsterDamage(actor, monster, amount, source, hit, ports);
    if (monster.当前生命值 <= 0) {
      settleMonsterDeath(actor, monster, hit, ports);
      return;
    }
    if (hit.knockback && hit.origin) knockBackDamagedMonster(actor, monster, hit.origin, ports);
    Reflect.apply(ports.effects.getHealthBar(actor, monster), monster, []);
  }
}
