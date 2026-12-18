import { applyProfession, grantProfessionStartingItem } from '../features/player/profession-rules.js';
import { normalizeProfession } from '../features/network/game-setup.js';
import { getItemOwner } from '../features/items/ownership.js';
import { isWorldActor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';

const profiles = new WeakMap();
const itemTypes = Object.freeze({
  steelSword: '钢制长剑',
  oakStaff: '橡木法杖',
  poisonDagger: '剧毒匕首',
  piercingArrow: '穿云箭',
  steelPlate: '钢制板甲',
  necromancerStaff: '死灵法杖',
});
const failure = (code) => Object.assign(new TypeError(code), { code });

function requireCurrent(record) {
  const { runtime, actor } = record;
  if (
    runtime.disposed ||
    runtime.players !== record.directory ||
    !isWorldActor(runtime, actor) ||
    actor.profession !== record.profession
  )
    throw failure('PROFESSION_ACTOR_CHANGED');
}

/** Each operation pins the real body's current roots, never the observer's player fields. */
function professionPorts(record) {
  const { runtime, actor } = record;
  const initial = actor.initialAttributes,
    inventory = actor.inventory,
    equipment = actor.equipment;
  const types = runtime.types;
  const constructors = new Map(
    Object.entries(itemTypes).map(([key, name]) => {
      const Type = types[name];
      if (typeof Type !== 'function') throw failure('PROFESSION_NATIVE_TYPE_MISSING');
      return [key, { name, Type, prototype: Type.prototype }];
    }),
  );
  const check = (selected) => {
    requireCurrent(record);
    if (
      selected !== actor ||
      runtime.types !== types ||
      actor.initialAttributes !== initial ||
      actor.inventory !== inventory ||
      actor.equipment !== equipment
    )
      throw failure('PROFESSION_ACTOR_CHANGED');
  };
  return {
    assertActor: check,
    createItem(selected, type, configuration) {
      check(selected);
      const entry = constructors.get(type);
      if (!entry || types[entry.name] !== entry.Type || entry.Type.prototype !== entry.prototype)
        throw failure('PROFESSION_NATIVE_TYPE_CHANGED');
      const item = Reflect.construct(entry.Type, [configuration]);
      check(selected);
      if (Object.getPrototypeOf(item) !== entry.prototype || getItemOwner(item))
        throw failure('PROFESSION_NATIVE_ITEM_CHANGED');
      // The original rule constructs all six candidates. Only its selected collection gets
      // an execution owner; unused candidates never execute local-use or gameplay callbacks.
      return item;
    },
    inventory: {
      collect(selected, item, direct) {
        check(selected);
        const result = runActorInventoryOperation(runtime, actor, 'collectItem', item, direct);
        check(selected);
        if (inventory.get(item.唯一标识) === item && getItemOwner(item) !== actor)
          throw failure('PROFESSION_ITEM_OWNER_MISMATCH');
        // Keep the original native collection-failure semantics, including full inventories.
        return result;
      },
    },
  };
}

function profile(runtime, actor) {
  if (runtime.disposed || !isWorldActor(runtime, actor)) throw failure('PROFESSION_ACTOR_INVALID');
  const profession = normalizeProfession(actor.profession);
  const previous = profiles.get(actor);
  if (previous) {
    if (previous.runtime !== runtime || previous.profession !== profession)
      throw failure('PROFESSION_ALREADY_APPLIED');
    requireCurrent(previous);
    return previous;
  }
  const record = {
    runtime,
    actor,
    directory: runtime.players,
    profession,
    initialized: false,
    applying: false,
    restarts: new WeakSet(),
  };
  profiles.set(actor, record);
  return record;
}

/** Birth-only full native effects. Repeated calls do not stack bonuses or mint another item. */
export function applyWorldActorProfession(runtime, actor, { giveItems = true } = {}) {
  const record = profile(runtime, actor);
  if (record.initialized || record.applying) return false;
  record.initialized = true;
  if (record.profession === null) return false;
  record.applying = true;
  try {
    applyProfession(actor, record.profession, giveItems, professionPorts(record));
    requireCurrent(record);
    return true;
  } finally {
    record.applying = false;
  }
}

/** Checkpoints already contain the original attributes and item identities; never replay birth. */
export function adoptWorldActorProfession(runtime, actor) {
  const record = profile(runtime, actor);
  record.initialized = true;
}

/** One real team-new-game lease may replace its discarded starter, without touching attributes. */
export function grantWorldActorProfessionStartingItem(runtime, actor, restartToken, current) {
  const record = profile(runtime, actor);
  if (
    !record.initialized ||
    record.applying ||
    !restartToken ||
    typeof restartToken !== 'object' ||
    typeof current !== 'function' ||
    current() !== true
  )
    throw failure('PROFESSION_RESTART_INVALID');
  if (record.restarts.has(restartToken)) return false;
  if (actor.inventory.size || actor.equipment.size) throw failure('PROFESSION_RESTART_INVALID');
  record.restarts.add(restartToken);
  if (record.profession === null) return false;
  const attributes = actor.attributes,
    initial = actor.initialAttributes;
  record.applying = true;
  try {
    const result = grantProfessionStartingItem(actor, record.profession, professionPorts(record));
    requireCurrent(record);
    if (current() !== true || actor.attributes !== attributes || actor.initialAttributes !== initial)
      throw failure('PROFESSION_RESTART_CHANGED');
    return result;
  } finally {
    record.applying = false;
  }
}

export function retireWorldActorProfession(actor) {
  profiles.delete(actor);
}
