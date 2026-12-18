// A rift remains an original ranged-trap monster. Its countdown is not an item identity,
// an inventory/reward capability, or a lease on the player originally targeted by the boss.
const rifts = new WeakMap();

export function validChaosRiftLifetime(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= 12;
}

export function markRestoredChaosRift(rift, remaining) {
  if (!validChaosRiftLifetime(remaining)) throw new TypeError('Invalid chaos rift lifetime');
  rift.生命周期 = remaining;
  rifts.set(rift, { update: null });
}

export function isChaosRift(rift) {
  return Boolean(rift && rifts.has(rift));
}

export function isChaosRiftTimer(rift) {
  const record = rift && rifts.get(rift);
  return Boolean(record?.update && rift.更新倒计时 === record.update);
}

export function chaosRiftLifetime(rift) {
  if (!isChaosRift(rift) || !validChaosRiftLifetime(rift.生命周期))
    throw new TypeError('Invalid live chaos rift countdown');
  return rift.生命周期;
}

export function removeChaosRiftTimer(world, monster) {
  if (isChaosRift(monster)) world.所有计时器 = world.所有计时器.filter((timer) => timer !== monster);
}

export function pruneChaosRiftTimers(world, monsters = world.所有怪物) {
  if (!world.所有计时器.some(isChaosRift)) return;
  const current = new Set(monsters);
  world.所有计时器 = world.所有计时器.filter((timer) => !isChaosRift(timer) || current.has(timer));
}

export function installChaosRiftCountdown(rift, { getWorld, floor, dungeon }, remaining = 12) {
  if (!validChaosRiftLifetime(remaining) || typeof getWorld !== 'function')
    throw new TypeError('Invalid chaos rift countdown source');
  const update = () => {
    const world = getWorld();
    // Inactive cached floors retain their remaining turns. A callback never crosses into
    // another floor or a replacement dungeon, even if the same coordinates are reused.
    if (world.当前层数 !== floor || world.地牢 !== dungeon) return;
    if (!world.所有计时器.includes(rift)) return;
    if (!world.所有怪物.includes(rift) || !(rift.当前生命值 > 0)) {
      removeChaosRiftTimer(world, rift);
      return;
    }
    if (!validChaosRiftLifetime(rift.生命周期)) throw new TypeError('Chaos rift countdown changed');
    rift.生命周期--;
    if (rift.生命周期 <= 0) {
      // The original damage/death callbacks, amount and source are retained.
      rift.受伤(999, '消散');
      removeChaosRiftTimer(world, rift);
    }
  };
  rift.生命周期 = remaining;
  rift.更新倒计时 = update;
  rifts.set(rift, { update });
  return rift;
}
