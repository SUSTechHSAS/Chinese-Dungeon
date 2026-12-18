/**
 * features/network/world-feedback
 * Online, the server applies combat and the client only receives the results: a new monster list
 * and roster in every update. Nothing showed that a teammate hit a monster, killed it, took damage
 * or went down. These pure diffs turn two consecutive snapshots into the feedback the single-player
 * game shows for the same events (floating numbers, a death mark, log lines). Protocol v2 only;
 * v1 sessions keep v1535's presentation.
 */

/** The fields compared between snapshots; monsters have no stable id on the wire. */
export function summarizeMonsters(monsters) {
  return (monsters ?? [])
    .filter((monster) => monster && Number.isFinite(monster.x) && Number.isFinite(monster.y))
    .map((monster) => ({
      x: monster.x,
      y: monster.y,
      hp: Number(monster.当前生命值),
      icon: monster.图标 ?? null,
    }));
}

const key = (x, y) => `${x},${y}`;

/**
 * Pair each monster of `next` with the one it was before: the monster that moved there (a
 * movement event names its start) or the one standing on the same cell with the same icon.
 * Returns damage / heal events for matched monsters, and a death for every monster of `previous`
 * that is matched by nothing, whose cell is now empty and was sent as changed (`changedCells`,
 * worldUpdate.脏单元格): the server lists only the monsters in view, so a monster that merely left
 * the view is not a death. `moves` are worldUpdate.怪物移动事件 ({ 起点?, 终点 }).
 */
export function diffMonsters(previous, next, moves = [], changedCells = []) {
  const before = new Map();
  for (const monster of previous) before.set(key(monster.x, monster.y), monster);
  const origin = new Map();
  for (const move of moves ?? [])
    if (move?.起点 && move?.终点) origin.set(key(move.终点.x, move.终点.y), key(move.起点.x, move.起点.y));
  const used = new Set();
  const events = [];
  const occupied = new Set(next.map((monster) => key(monster.x, monster.y)));
  for (const monster of next) {
    const from = origin.get(key(monster.x, monster.y)) ?? key(monster.x, monster.y);
    const old = before.get(from);
    if (!old || used.has(from) || old.icon !== monster.icon) continue;
    used.add(from);
    const change = monster.hp - old.hp;
    if (!Number.isFinite(change) || Math.abs(change) < 0.5) continue;
    events.push({
      kind: change < 0 ? 'damage' : 'heal',
      x: monster.x,
      y: monster.y,
      amount: Math.abs(change),
    });
  }
  const changed = new Set((changedCells ?? []).map((cell) => key(cell.x, cell.y)));
  const movedFrom = new Set(origin.values());
  for (const [at, old] of before)
    if (!used.has(at) && changed.has(at) && !occupied.has(at) && !movedFrom.has(at))
      events.push({ kind: 'death', x: old.x, y: old.y, amount: 0 });
  return events;
}

/**
 * Teammates' health between two rosters: damage, healing, going down and getting back up.
 * Entries without 生命 (servers that do not send health) produce nothing.
 */
export function diffRoster(previous, next) {
  const before = new Map((previous ?? []).map((player) => [player.id, player]));
  const events = [];
  for (const player of next ?? []) {
    const old = before.get(player.id);
    if (!old) continue;
    const at = { id: player.id, 名称: player.名称 ?? player.id, x: player.x, y: player.y };
    if (player.倒地 === true && old.倒地 !== true) events.push({ ...at, kind: 'down', amount: 0 });
    else if (player.倒地 !== true && old.倒地 === true) events.push({ ...at, kind: 'up', amount: 0 });
    const change = Number(player.生命) - Number(old.生命);
    if (Number.isFinite(change) && Math.abs(change) >= 0.5)
      events.push({ ...at, kind: change < 0 ? 'damage' : 'heal', amount: Math.abs(change) });
  }
  return events;
}
