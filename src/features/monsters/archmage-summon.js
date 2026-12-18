const directions = [
  { dx: -1, dy: -1 },
  { dx: 1, dy: -1 },
  { dx: -1, dy: 1 },
  { dx: 1, dy: 1 },
];

function positionIsAvailable(actor, monster, x, y, ports) {
  const isLegal = ports.entity.getPositionLegal(actor, monster);
  return (
    Reflect.apply(isLegal, monster, [x, y]) &&
    !ports.world.dungeon[y][x].关联怪物 &&
    !ports.world.dungeon[y][x].关联物品
  );
}

function findSummonPosition(actor, monster, position, ports) {
  for (const { dx, dy } of directions) {
    const x = monster.x + dx;
    const y = monster.y + dy;
    if (positionIsAvailable(actor, monster, x, y, ports)) return { x, y };
  }
  return position;
}

function collectSummonPool(actor, ports) {
  const candidates = [];
  const excluded = [
    ports.types.archmage,
    ports.types.getMinotaur(actor),
    ports.types.getTombstone(actor),
    ports.types.getThroneGuardian(actor),
    ports.types.getRoyalGuard(actor),
    ports.types.getRevivingMonster(actor),
    ports.types.getGiantMonster(actor),
    ports.types.getTrackingWindMissileHead(actor),
    ports.types.getCentipedePart(actor),
  ];
  const monsterPool = ports.world.monsterPool;
  for (const roomType in monsterPool) {
    monsterPool[roomType].forEach((config) => {
      const Type = config?.类;
      if (typeof Type !== 'function' || !Number.isFinite(config.权重) || config.权重 <= 0) return;
      // Pool entries store constructors. Exclude both the named classes and derived variants.
      if (excluded.some((base) => base && (Type === base || Type.prototype instanceof base))) return;
      candidates.push(config);
    });
  }
  return candidates;
}

/** Keep summon placement, pool filtering, per-child randomness and terrain settlement ordered. */
export function castArchmageSummon(actor, monster, ports) {
  if (actor !== ports.actor) throw new TypeError('Archmage summon actor does not match ports');
  if (monster.技能冷却.召唤术 > 0) return false;

  let position = findSummonPosition(actor, monster, null, ports);
  if (!position) {
    ports.effects.getLog(actor).call(void 0, `${monster.类型} 尝试召唤，但周围没有可用空间！`, '信息');
    return false;
  }

  const skillTarget = ports.target.resolveSkillTarget(actor, monster);
  if (!skillTarget) return false;
  const trackingCount = skillTarget.actor.trackingMonsterCount;
  let summonCount = 2;
  if (trackingCount >= 5) return false;
  if (trackingCount >= 3) summonCount = 1;

  const candidates = collectSummonPool(actor, ports);
  const totalWeight = candidates.reduce((sum, candidate) => sum + candidate.权重, 0);
  if (!totalWeight || !Number.isFinite(totalWeight)) return false;
  let placed = 0;
  for (let index = 0; index < summonCount; index++) {
    let randomValue = ports.effects.getRandom(actor).call(void 0) * totalWeight;
    let selected = null;

    for (const candidate of candidates) {
      if (randomValue <= candidate.权重) {
        selected = candidate;
        break;
      }
      randomValue -= candidate.权重;
    }

    if (!selected || !positionIsAvailable(actor, monster, position.x, position.y, ports)) break;

    const summoned = new selected.类({
      x: position.x,
      y: position.y,
      房间ID: ports.world.roomMap[position.y][position.x],
      状态: ports.types.getActiveMonsterState(actor),
      强化: ports.effects.getRandom(actor).call(void 0) < 0.3,
    });
    if (!ports.effects.getPlaceMonster(actor).call(void 0, summoned, position.x, position.y)) break;
    if (ports.world.dungeon[position.y]?.[position.x]?.关联怪物 !== summoned) break;
    placed++;
    Reflect.apply(ports.entity.getTerrainEffect(actor, summoned), summoned, []);
    ports.effects.getPlanCellEffects(actor).call(void 0, [{ x: position.x, y: position.y }], '800080');
    position = findSummonPosition(actor, monster, position, ports);
  }

  if (!placed) return false;
  ports.effects.getNotify(actor).call(void 0, `${monster.类型} 使用了召唤术！`, '信息');
  monster.技能冷却.召唤术 = 8;
  return true;
}
