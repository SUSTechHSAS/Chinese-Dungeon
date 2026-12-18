const CODE = 'SPECIAL_FLOOR_CHECKPOINT_INVALID';
const crystalFamilies = new Set(['火焰', '冰霜', '奥术', '剧毒']);
const floorFields = ['floor', 'crystals', 'guards', 'portalId', 'portalCreated'];
const crystalFields = ['id', 'x', 'y', 'crystalId', 'destroyed'];
const guardFields = ['id', 'index', 'x', 'y', 'dead', 'portalId', 'portalCreated', 'skillRemaining'];
const states = new Set(['locked', 'pending', 'placed']);
const requireValue = (condition) => {
  if (!condition) throw Object.assign(new TypeError('Native special floor: ' + CODE), { code: CODE });
};
const identity = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const coordinate = (value) => Number.isSafeInteger(value) && value >= 0 && value < 512;

function ownValue(value, key) {
  const descriptor = value && Object.getOwnPropertyDescriptor(value, key);
  requireValue(descriptor && Object.hasOwn(descriptor, 'value'));
  return descriptor.value;
}

function readRecord(value, fields) {
  requireValue(value && Object.getPrototypeOf(value) === Object.prototype);
  requireValue(Reflect.ownKeys(value).length === fields.length);
  return Object.fromEntries(fields.map((key) => [key, ownValue(value, key)]));
}

function readList(value, maximum) {
  requireValue(Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype);
  requireValue(value.length <= maximum && Reflect.ownKeys(value).length === value.length + 1);
  return Array.from({ length: value.length }, (_, index) => ownValue(value, index));
}

function readExitState(source, complete, version) {
  requireValue(typeof source.portalCreated === 'boolean');
  requireValue(source.portalId === null || identity(source.portalId));
  requireValue(source.portalCreated === (source.portalId !== null));
  const state =
    version === 1 ? (source.portalCreated ? 'placed' : complete ? 'pending' : 'locked') : source.exitState;
  requireValue(states.has(state));
  requireValue(complete ? state !== 'locked' : state === 'locked');
  requireValue((state === 'placed') === source.portalCreated);
  return state;
}

/** JSON-only objective receipts, not world sources or permission to replay an objective.
 * Version 1 could prove a dead guard without a portal; that exact thin receipt becomes pending.
 * Its library format never supported a failed fourth-crystal exit, so retain the old equivalence.
 * The trusted checkpoint reader must still prove all IDs/cells/owners against the complete graph.
 */
export function readSpecialFloorObjectiveState(saved) {
  const data = readRecord(saved, ['version', 'floors']);
  requireValue(data.version === 1 || data.version === 2);
  const declared = new Set(),
    identities = new Set();
  const claim = (id) => {
    requireValue(identity(id) && !identities.has(id));
    identities.add(id);
  };
  const floors = readList(data.floors, 2).map((entry) => {
    requireValue(entry && Object.getPrototypeOf(entry) === Object.prototype);
    const floor = ownValue(entry, 'floor');
    requireValue((floor === 10 || floor === 15) && !declared.has(floor));
    declared.add(floor);
    const library = floor === 10;
    const source = readRecord(
      entry,
      data.version === 2 && library ? [...floorFields, 'exitState'] : floorFields,
    );
    const crystals = readList(source.crystals, 4),
      guards = readList(source.guards, 1);
    if (library) {
      requireValue(crystals.length === 4 && guards.length === 0);
      const families = new Set();
      const receipts = crystals.map((value) => {
        const crystal = readRecord(value, crystalFields);
        requireValue(coordinate(crystal.x) && coordinate(crystal.y));
        requireValue(typeof crystal.destroyed === 'boolean');
        requireValue(crystalFamilies.has(crystal.crystalId) && !families.has(crystal.crystalId));
        families.add(crystal.crystalId);
        claim(crystal.id);
        return Object.freeze(crystal);
      });
      const complete = receipts.every((crystal) => crystal.destroyed);
      if (data.version === 1) requireValue(source.portalCreated === complete);
      const exitState = readExitState(source, complete, data.version);
      if (source.portalId !== null) claim(source.portalId);
      return Object.freeze({
        floor,
        crystals: Object.freeze(receipts),
        guards: Object.freeze([]),
        portalId: source.portalId,
        portalCreated: source.portalCreated,
        exitState,
      });
    }

    requireValue(crystals.length === 0 && guards.length === 1);
    requireValue(source.portalId === null && source.portalCreated === false);
    const guard = readRecord(guards[0], data.version === 2 ? [...guardFields, 'exitState'] : guardFields);
    requireValue(guard.id === 'final-guard' && coordinate(guard.x) && coordinate(guard.y));
    requireValue(typeof guard.dead === 'boolean');
    requireValue(
      guard.dead
        ? guard.index === null
        : Number.isSafeInteger(guard.index) && guard.index >= 0 && guard.index < 512 * 512,
    );
    const remaining = readRecord(guard.skillRemaining, ['slash', 'summon']);
    requireValue(Number.isSafeInteger(remaining.slash) && remaining.slash >= 0 && remaining.slash <= 5);
    requireValue(Number.isSafeInteger(remaining.summon) && remaining.summon >= 0 && remaining.summon <= 8);
    const exitState = readExitState(guard, guard.dead, data.version);
    if (guard.portalId !== null) claim(guard.portalId);
    const receipt = Object.freeze({ ...guard, skillRemaining: Object.freeze(remaining), exitState });
    return Object.freeze({
      floor,
      crystals: Object.freeze([]),
      guards: Object.freeze([receipt]),
      portalId: null,
      portalCreated: false,
    });
  });
  return Object.freeze({ version: 2, floors: Object.freeze(floors) });
}
