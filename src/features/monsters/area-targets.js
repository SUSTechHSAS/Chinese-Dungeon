/** An area effect keeps its source lease separately from the lifetime of each actual victim. */
export function selectMonsterAreaPorts(actor, monster, ports) {
  return ports.area?.createPorts(actor, monster) ?? ports;
}

function add(map, x, y, value) {
  const key = `${x},${y}`;
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}

export function isMonsterAreaPetTargetCurrent(candidate) {
  return Boolean((candidate?.owner?.present ?? candidate?.owner?.current)?.() && candidate.current?.());
}

/** Snapshot identities once per cast; rebuild only positions once per delayed wave/strike.
 * The chosen target remains first, but aggro does not confer immunity on other bodies/pets.
 */
export function captureMonsterAreaTargets(
  actor,
  monster,
  target,
  ports,
  { includeDormantPets = false } = {},
) {
  const sourceCurrent = ports.target.captureSource?.(actor, monster) ?? (() => true);
  const supplied = ports.target.listAreaTargets?.(actor, monster) ?? [target];
  const seen = new Set();
  const entries = [target, ...supplied]
    .filter((entry) => {
      if (!entry || seen.has(entry.actor)) return false;
      seen.add(entry.actor);
      return true;
    })
    .map((entry) => {
      const owner = entry.actor,
        position = entry.position;
      const captured = ports.target.captureActor?.(owner) ?? (() => true);
      const ownerCurrent = ports.target.captureActorPresence?.(owner) ?? captured;
      const current = () => sourceCurrent() && captured();
      const present = () => sourceCurrent() && ownerCurrent();
      return {
        actor: owner,
        position,
        current,
        present,
        pets: [...entry.pets].map((pet) => ({
          pet,
          current:
            ports.target.capturePet?.(owner, pet) ??
            (() => current() && owner.activePets?.includes(pet) !== false),
        })),
      };
    });
  const floor = () => ('currentFloor' in ports.world ? ports.world.currentFloor : ports.world.当前层数);
  const petCurrent = (entry, candidate) => {
    const pet = candidate.pet;
    return (
      entry.present() &&
      candidate.current() &&
      pet?.是否已放置 === true &&
      (includeDormantPets || !pet.自定义数据.get('休眠中')) &&
      pet.层数 == floor()
    );
  };
  return {
    current: sourceCurrent,
    index() {
      const bodies = new Map(),
        pets = new Map();
      let dirty = true;
      const refresh = () => {
        if (!dirty) return;
        dirty = false;
        bodies.clear();
        pets.clear();
        if (sourceCurrent())
          for (const entry of entries) {
            if (!entry.present()) continue;
            if (entry.current()) add(bodies, entry.position.x, entry.position.y, entry);
            for (const candidate of entry.pets)
              if (petCurrent(entry, candidate))
                add(pets, candidate.pet.x, candidate.pet.y, { owner: entry, ...candidate });
          }
      };
      return {
        invalidate() {
          dirty = true;
        },
        bodiesAt(x, y) {
          refresh();
          return (bodies.get(`${x},${y}`) ?? []).filter(
            (entry) => entry.current() && entry.position.x === x && entry.position.y === y,
          );
        },
        petsAt(x, y) {
          refresh();
          return (pets.get(`${x},${y}`) ?? []).filter(
            (candidate) =>
              petCurrent(candidate.owner, candidate) && candidate.pet.x === x && candidate.pet.y === y,
          );
        },
        bodiesInPath(path) {
          return entries.filter(
            (entry) =>
              entry.current() &&
              path.some((point) => point.x === entry.position.x && point.y === entry.position.y),
          );
        },
        petsInPath(path) {
          const result = [];
          for (const entry of entries)
            for (const candidate of entry.pets)
              if (
                petCurrent(entry, candidate) &&
                path.some((point) => point.x === candidate.pet.x && point.y === candidate.pet.y)
              )
                result.push({ owner: entry, ...candidate });
          return result;
        },
      };
    },
  };
}
