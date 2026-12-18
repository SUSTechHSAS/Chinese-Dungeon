import { getActiveEquipment } from './equipment-query.js';

function collectTargets(origin, range, terrain, paths, acceptTarget) {
  const candidates = [];
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      const x = origin.x + dx;
      const y = origin.y + dy;
      if (
        x >= 0 &&
        x < terrain.size &&
        y >= 0 &&
        y < terrain.size &&
        terrain.cells[y][x].关联怪物?.状态 === terrain.activeMonsterState &&
        terrain.monsterStates.get(terrain.cells[y][x].关联怪物)?.类型 !== '魅惑'
      ) {
        const monster = terrain.cells[y][x].关联怪物;
        if (monster instanceof terrain.type('骷髅仆从')) continue;
        if (acceptTarget && !acceptTarget(monster)) continue;
        if (paths.lineOfSight.call(void 0, origin.x, origin.y, x, y, range)) {
          candidates.push({ 怪物: monster, 距离: Math.abs(dx) + Math.abs(dy), x, y });
        }
      }
    }
  }
  return candidates;
}

function rankTargets(candidates, terrain) {
  return candidates.sort((a, b) => {
    if (a.距离 !== b.距离) return a.距离 - b.距离;
    const lowA = a.怪物 instanceof terrain.type('巡逻怪物') || a.怪物 instanceof terrain.type('远射陷阱');
    const lowB = b.怪物 instanceof terrain.type('巡逻怪物') || b.怪物 instanceof terrain.type('远射陷阱');
    if (lowA && !lowB) return 1;
    if (!lowA && lowB) return -1;
    return 0;
  });
}

function targetPaths(targets, origin, range, paths) {
  const routes = [];
  const monsters = [];
  for (const target of targets) {
    let route;
    if (paths.quickLine.call(void 0, origin.x, origin.y, target.x, target.y, range)) {
      route = paths.straightPath.call(void 0, origin.x, origin.y, target.x, target.y);
    } else {
      route = paths.gridPath.call(void 0, origin.x, origin.y, target.x, target.y, range, true);
    }
    if (route) {
      route.shift();
      routes.push(route);
      monsters.push(target.怪物);
    }
  }
  return routes.length > 0 ? { 路径: routes, 怪物: monsters } : { 路径: null, 怪物: null };
}

/** Paths are actor-bound callbacks; candidate scanning remains a shared-world read. */
export function findPlayerTargets(actor, count, range, origin, terrain, paths, acceptTarget) {
  // Legacy weather capping precedes null/default weapon-range resolution.
  if (terrain.weather.includes('诡魅') && range > 2) range = 2;
  let distance = range;
  if (range === null) {
    const weapon = getActiveEquipment(actor)
      .filter((item) => item != null)
      .find((item) => item.类型 === '武器' && item.堆叠数量 > 0 && item.自定义数据.get('冷却剩余') === 0);
    if (!weapon) return { 路径: null, 怪物: null };
    distance = weapon.最终攻击范围;
  }
  const candidates = collectTargets(origin, distance, terrain, paths, acceptTarget);
  return targetPaths(rankTargets(candidates, terrain).slice(0, count), origin, distance, paths);
}
