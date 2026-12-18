import { applyProfession } from '../features/player/profession-rules.js';
import { collectActorInventoryItem } from './player-items.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();
const professionTypeNames = Object.freeze({
  steelSword: '钢制长剑',
  oakStaff: '橡木法杖',
  poisonDagger: '剧毒匕首',
  piercingArrow: '穿云箭',
  steelPlate: '钢制板甲',
  necromancerStaff: '死灵法杖',
});

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Profession effects require an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Profession effects require this runtime local actor');
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    createItem(actor, type, config) {
      assertActor(actor);
      const constructor = runtime.types[professionTypeNames[type]];
      if (typeof constructor !== 'function') throw new TypeError(`Missing profession item type: ${type}`);
      return new constructor(config);
    },
    inventory: {
      collect(actor, item, direct) {
        assertActor(actor);
        return collectActorInventoryItem(runtime, actor, item, direct);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function applyProfessionForRuntime(runtime, actor, profession, giveItems = true) {
  assertLocalActor(runtime, actor);
  return applyProfession(actor, profession, giveItems, getPorts(runtime));
}

/** Keep the runtime rule dynamic while binding the explicitly selected actor. */
export function getLocalProfessionApplication(runtime, actor) {
  assertLocalActor(runtime, actor);
  const application = runtime.rules.professions.应用职业效果;
  if (application?.name !== '应用职业效果' || application.length < 2) return application;
  return (profession, giveItems = true) => Reflect.apply(application, void 0, [actor, profession, giveItems]);
}
