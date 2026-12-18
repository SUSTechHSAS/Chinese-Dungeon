import { isPlayerContext } from './context.js';
import { updateCleansingPriceSourceAfterUpgrade } from '../items/cleansing-permanent-buffs.js';
import { recordUpgradeBonus } from './bonus-summary.js';

/**
 * Select weighted, non-repeating talent objects using the supplied random
 * capability. Keep the normal legacy draw/retry order, but never spin forever
 * on a small/invalid pool or a repeating random source.
 */
export function selectUpgradeTalents(talents, random, count = 3, receiver = undefined) {
  if (
    !Array.isArray(talents) ||
    talents.length > 4096 ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    typeof random !== 'function'
  )
    throw new TypeError('Invalid upgrade selection inputs');
  const seen = new Set(),
    eligible = [];
  for (const talent of talents) {
    if (!talent || typeof talent !== 'object' || !Number.isFinite(talent.权重) || talent.权重 <= 0) continue;
    const key = typeof talent.id === 'string' && talent.id ? talent.id : talent;
    if (seen.has(key)) continue;
    seen.add(key);
    eligible.push({ talent, weight: talent.权重 });
  }
  const draw = (pool) => {
    const total = pool.reduce((sum, entry) => sum + entry.weight, 0);
    if (!Number.isFinite(total) || total <= 0) throw new TypeError('Invalid upgrade weight total');
    const value = random.call(receiver);
    if (!Number.isFinite(value) || value < 0 || value >= 1)
      throw new TypeError('Invalid upgrade random value');
    let remaining = value * total;
    for (const entry of pool) {
      remaining -= entry.weight;
      if (remaining <= 0) return entry.talent;
    }
    return pool.at(-1).talent;
  };
  const choices = [],
    wanted = Math.min(count, eligible.length);
  for (let tries = 0; choices.length < wanted && tries < 32; tries++) {
    const choice = draw(eligible);
    if (!choices.includes(choice)) choices.push(choice);
  }
  // The bounded fallback draws only from remaining positive-weight choices.
  while (choices.length < wanted)
    choices.push(draw(eligible.filter((entry) => !choices.includes(entry.talent))));
  return choices;
}

const settling = new WeakSet();
const transient = new Set(['当前生命值', '当前能量值', '允许移动']);

/** Apply a selected talent through the actor-owned capability supplied by the application layer. */
export function applyUpgradeTalent(actor, talent, capabilities) {
  if (!isPlayerContext(actor)) throw new TypeError('Upgrade selection requires an explicit player actor');
  if (!capabilities || typeof capabilities.applyTalent !== 'function') {
    throw new TypeError('Missing player upgrade capability: applyTalent');
  }
  if (settling.has(actor)) throw new TypeError('Upgrade is already settling for this actor');
  const attributes = actor.attributes,
    permanent = actor.permanentBuffs,
    initial = actor.initialAttributes;
  if (!attributes || !permanent || attributes === permanent)
    throw new TypeError('Upgrade requires distinct attribute and permanent-buff records');
  const before = { ...attributes },
    oldBuffs = { ...permanent };
  const restore = () => {
    if (
      actor.attributes !== attributes ||
      actor.permanentBuffs !== permanent ||
      actor.initialAttributes !== initial
    )
      return;
    for (const key of new Set([...Object.keys(attributes), ...Object.keys(before)])) {
      if (transient.has(key)) continue;
      if (Object.hasOwn(before, key)) attributes[key] = before[key];
      else delete attributes[key];
    }
    for (const key of Object.keys(permanent)) if (!Object.hasOwn(oldBuffs, key)) delete permanent[key];
    Object.assign(permanent, oldBuffs);
  };
  settling.add(actor);
  try {
    const result = capabilities.applyTalent(actor, talent);
    if (result === false) {
      restore();
      return false;
    }
    if (result && typeof result.then === 'function')
      throw new TypeError('Upgrade talents must settle synchronously');
    if (
      actor.attributes !== attributes ||
      actor.permanentBuffs !== permanent ||
      actor.initialAttributes !== initial
    )
      throw new TypeError('Upgrade owner attributes changed during settlement');
    const gains = [];
    for (const [key, value] of Object.entries(attributes)) {
      if (transient.has(key) || typeof value !== 'number' || Object.is(value, before[key])) continue;
      if (['__proto__', 'constructor', 'prototype'].includes(key))
        throw new TypeError('Invalid upgrade attribute');
      const previous = before[key] ?? 0,
        base = permanent[key] ?? 0;
      if (
        !Number.isFinite(previous) ||
        !Number.isFinite(value) ||
        !Number.isFinite(base) ||
        !Number.isFinite(base + value - previous)
      )
        throw new TypeError('Invalid permanent upgrade amount');
      gains.push([key, base + value - previous]);
    }
    for (const [key, value] of gains) permanent[key] = value;
    updateCleansingPriceSourceAfterUpgrade(actor, talent, before.商店价格倍率);
    recordUpgradeBonus(permanent, talent);
    return result;
  } catch (error) {
    restore();
    throw error;
  } finally {
    settling.delete(actor);
  }
}

/** Plain upgrade choices only: callbacks and private player data never cross this boundary. */
export function isUpgradeView(data) {
  const text = (value, limit = 256) => typeof value === 'string' && value.length > 0 && value.length <= limit;
  const counter = (value) => Number.isSafeInteger(value) && value >= 0;
  if (!data || data.type !== 'upgrade' || !text(data.phaseId) || !text(data.sessionId)) return false;
  if (data.closed === true) return true;
  return (
    Number.isSafeInteger(data.floor) &&
    text(data.title) &&
    counter(data.remaining) &&
    Array.isArray(data.choices) &&
    data.choices.length > 0 &&
    data.choices.length <= 3 &&
    data.choices.every(
      (choice) =>
        text(choice?.choiceId, 64) &&
        text(choice.name) &&
        text(choice.description, 2048) &&
        text(choice.icon, 64) &&
        text(choice.rarity, 64) &&
        Object.keys(choice).every((key) =>
          ['choiceId', 'name', 'description', 'icon', 'rarity'].includes(key),
        ),
    ) &&
    new Set(data.choices.map((choice) => choice.choiceId)).size === data.choices.length &&
    (data.selected === null || data.choices.some((choice) => choice.choiceId === data.selected))
  );
}
