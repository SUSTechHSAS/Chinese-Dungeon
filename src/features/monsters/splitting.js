import { shuffleInPlace } from '../../core/shuffle.js';
function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

const splitDirections = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];

function randomizeDirections(actor, ports) {
  const directions = splitDirections.map(([dx, dy]) => [dx, dy]);
  shuffleInPlace(directions, () => invoke(ports.effects.getRandom, actor, []));
  return directions;
}

/** The split monster's four-way random split is distinct from slime's fixed multi-child split. */
export function splitMonster(actor, monster, ports) {
  const directions = randomizeDirections(actor, ports);
  const activeCount = ports.world.monsters.filter(
    (entry) => entry.状态 === ports.data.activeMonsterState && !(entry instanceof ports.types.patrolMonster),
  ).length;
  if (activeCount > 12) return;

  for (const [dx, dy] of directions) {
    const x = monster.x + dx;
    const y = monster.y + dy;
    if (!invoke(ports.effects.getPositionAvailable, actor, [x, y, true])) continue;

    const child = new ports.types.splitMonster({
      强化: monster.强化,
      分裂冷却: monster.分裂冷却,
    });
    child.当前生命值 = Math.max(1, monster.生命值 - monster.当前生命值);
    if (invoke(ports.effects.getPlaceMonster, actor, [child, x, y])) {
      child.状态 = ports.data.activeMonsterState;
      invoke(ports.effects.getPlanCellEffects, actor, [[{ x, y }], 'FFC0CB']);
      return;
    }
  }
}

/** Preserve the base movement first, then the alive/active gate and cooldown timing. */
export function moveSplitMonster(actor, monster, ports, moveBase) {
  moveBase();
  if (monster.当前生命值 <= 0 || monster.状态 !== ports.data.activeMonsterState) return;

  if (monster.分裂冷却剩余 > 0) monster.分裂冷却剩余--;
  else {
    splitMonster(actor, monster, ports);
    monster.分裂冷却剩余 = monster.分裂冷却;
  }
}
