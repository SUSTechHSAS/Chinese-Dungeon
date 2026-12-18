/**
 * features/monsters/targeting
 * Target selection for a monster. Candidates come from an actor directory — every player's own
 * body, active pets and summons — so the same rule serves one player or several.
 */
import { canMonsterTargetActor } from './skill-target.js';

/** Charmed monsters hunt other monsters; the chosen one is remembered on the monster itself. */
export function findNearestMonsterTarget(scope, monster) {
  if (scope.ports.shouldTickMonster?.(monster) === false) return null;
  let 最近距离 = Infinity;
  let 最近目标 = null;

  scope.ports.world.所有怪物.forEach((其他怪物) => {
    if (
      scope.ports.shouldTickMonster?.(其他怪物) === false ||
      其他怪物 === monster ||
      其他怪物.当前生命值 <= 0 ||
      其他怪物.状态 === scope.ports.data.怪物状态.休眠 ||
      ['冻结', '魅惑'].includes(scope.ports.world.怪物状态表.get(其他怪物)?.类型) ||
      其他怪物 instanceof scope.ports.types.大魔法师
    )
      return;

    const 距离 = Math.abs(monster.x - 其他怪物.x) + Math.abs(monster.y - 其他怪物.y);
    if (
      距离 < 最近距离 &&
      Reflect.apply(scope.ports.effects.getCheckLineOfSight(scope.actor), undefined, [
        monster.x,
        monster.y,
        其他怪物.x,
        其他怪物.y,
      ])
    ) {
      最近距离 = 距离;
      最近目标 = 其他怪物;
    }
  });
  monster.魅惑目标怪物 = 最近目标;
  return 最近目标 ? { x: 最近目标.x, y: 最近目标.y } : { x: monster.x, y: monster.y };
}

/**
 * Every player body, pet and summon is a candidate. Visibility and sleep come from the candidate's
 * own owner, so two players never share one flag.
 */
function collectMonsterCandidates(scope) {
  const candidates = [];
  for (const owner of scope.actors) {
    if (!canMonsterTargetActor(scope, owner)) continue;
    candidates.push({ target: owner.position, owner, isBody: true });
    for (const pet of owner.activePets)
      if (scope.ports.canTargetPet?.(owner, pet) !== false && scope.ports.shouldTickSource?.(pet) !== false)
        candidates.push({ target: pet, owner, isBody: false });
    for (const summon of owner.summons)
      if (scope.ports.shouldTickMonster?.(summon) !== false)
        candidates.push({ target: summon, owner, isBody: false, isSummon: true });
  }
  return candidates;
}

/** A living hatred target wins outright; otherwise the nearest eligible candidate is chosen. */
export function chooseMonsterTarget(scope, monster) {
  if (scope.ports.shouldTickMonster?.(monster) === false) return null;
  if (scope.ports.world.怪物状态表.get(monster)?.类型 === '魅惑') {
    return monster.寻找最近怪物目标();
  }
  if (
    monster.仇恨 instanceof scope.ports.types.怪物 &&
    monster.仇恨.当前生命值 > 0 &&
    scope.ports.shouldTickMonster?.(monster.仇恨) !== false
  ) {
    return monster.仇恨;
  } else {
    monster.仇恨 = null;
  }

  const candidates = collectMonsterCandidates(scope);
  let 最近目标 = null;
  let 最小距离 = Infinity;

  candidates.forEach((candidate) => {
    const { target, owner, isBody } = candidate;
    // Skeletons/mercenaries are monsters, not pet items: they have no 自定义数据 or 是否已放置.
    // A live roster entry and its actual occupied cell must both agree before it can be hunted.
    const monsterSummon =
      candidate.isSummon &&
      target instanceof scope.ports.types.怪物 &&
      target.当前生命值 > 0 &&
      scope.ports.world.所有怪物.includes(target) &&
      scope.ports.world.地牢?.[target.y]?.[target.x]?.关联怪物 === target;
    if (
      target &&
      (target?.自定义数据?.get('当前生命值') > 0 || isBody || monsterSummon) &&
      (target.是否已放置 || isBody || monsterSummon) &&
      (!target?.自定义数据?.get('休眠中') || isBody || monsterSummon)
    ) {
      if (isBody && owner.statuses.some((s) => s.类型 === '隐身')) return;
      if (target instanceof scope.ports.types.宠物 && owner.petStatuses.get(target)?.类型 === '隐身') return;
      const 距离 = Math.abs(monster.x - target.x) + Math.abs(monster.y - target.y);
      if (距离 < 最小距离) {
        最小距离 = 距离;
        最近目标 = target;
      }
    }
  });

  if (最近目标) return 最近目标;
  // The fallback stays unconditional: even a hidden body is preferred over no target at all.
  let 最近身体 = null;
  let 最近身体距离 = Infinity;
  for (const { target, isBody } of candidates) {
    if (!isBody) continue;
    const 距离 = Math.abs(monster.x - target.x) + Math.abs(monster.y - target.y);
    if (距离 < 最近身体距离) {
      最近身体距离 = 距离;
      最近身体 = target;
    }
  }
  return 最近身体;
}
