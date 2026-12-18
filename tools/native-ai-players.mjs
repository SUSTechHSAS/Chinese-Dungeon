import { io } from 'socket.io-client';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { PROFESSION_SELECTION_CAPABILITY } from '../src/features/network/character-creation.js';
import { NAME_RESUME_CAPABILITY } from '../src/features/network/player-identity.js';
import { SESSION_RESUME_CAPABILITY } from '../src/features/network/server-messages.js';
import { isNativeAiName } from '../src/features/network/ai-identity.js';
import { PARTY_WALK_THROUGH_CAPABILITY } from '../src/features/network/action-parity.js';
import { isAdjacentRescuePosition } from '../src/features/network/rescue-target.js';
import {
  COMPACT_MONSTERS_CAPABILITY,
  resolveCompactMonsterSlots,
} from '../src/features/network/compact-monster-state.js';
export { isNativeAiName } from '../src/features/network/ai-identity.js';

const PROFESSIONS = Object.freeze(['战士', '法师', '忍者', '游侠', '甲兵', '死灵']);
const CELL = Object.freeze({ WALL: 0, LOCKED: 4, DOWNSTAIRS: 6, UPSTAIRS: 7 });
const STEP = Object.freeze([
  { dx: 0, dy: -1, key: 'N', exitWall: '上', entryWall: '下' },
  { dx: 1, dy: 0, key: 'E', exitWall: '右', entryWall: '左' },
  { dx: 0, dy: 1, key: 'S', exitWall: '下', entryWall: '上' },
  { dx: -1, dy: 0, key: 'W', exitWall: '左', entryWall: '右' },
]);
const obstacleIndexes = new WeakMap();
const cellIndex = (x, y, size) => y * size + x;

function blockedItemCells(map) {
  const items = map.序列化地上物品;
  const size = map.序列化地牢格子.length;
  let entry = obstacleIndexes.get(map);
  if (!entry || entry.items !== items) {
    const cells = new Set((items ?? []).filter((item) =>
      item.类名 === '栅栏' || item.配置.阻碍移动 === true,
    ).map(({ 配置: { x, y } }) => cellIndex(x, y, size)));
    obstacleIndexes.set(map, (entry = { items, cells }));
  }
  return entry.cells;
}

const usage = `用法: node tools/native-ai-players.mjs [选项]

选项:
  --url URL                  Socket.IO 服务器地址 (默认 http://127.0.0.1:3000)
  --namespace /NAME          房间命名空间 (默认 /)
  --bots N                   外置 AI 玩家数量 (默认 1, 最大 32)
  --name-prefix TEXT         昵称前缀 (默认 AI队友)
  --profession NAME          新角色职业 (默认 战士)
  --interval-ms N            决策检查间隔 (默认 150)
  --duration-ms N            运行时长，0 表示持续运行 (默认 0)
  --help                     显示帮助

示例:
  node tools/native-ai-players.mjs --url http://127.0.0.1:3000 --bots 3 --interval-ms 150
`;

function failure(code) {
  return Object.assign(new Error(code), { code });
}

function boundedInteger(value, min, max, code) {
  if (!/^\d+$/.test(String(value))) throw failure(code);
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) throw failure(code);
  return number;
}

export function parseNativeAiArguments(args) {
  const options = {
    url: 'http://127.0.0.1:3000',
    namespace: '/',
    bots: 1,
    namePrefix: 'AI队友',
    profession: '战士',
    intervalMs: 150,
    durationMs: 0,
  };
  const keys = new Set();
  const parsers = {
    '--url': (value) => {
      let url;
      try {
        url = new URL(value);
      } catch {
        throw failure('INVALID_URL');
      }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
        throw failure('INVALID_URL');
      return url.origin;
    },
    '--namespace': (value) => {
      if (!/^\/[\w-]{0,40}$/.test(value)) throw failure('INVALID_NAMESPACE');
      return value;
    },
    '--bots': (value) => boundedInteger(value, 1, 32, 'INVALID_BOT_COUNT'),
    '--name-prefix': (value) => {
      const prefix = value.replace(/[\u0000-\u001f\u007f<>&"']/g, '').trim();
      if (!prefix || prefix.length > 13) throw failure('INVALID_NAME_PREFIX');
      return prefix;
    },
    '--profession': (value) => {
      if (!PROFESSIONS.includes(value)) throw failure('INVALID_PROFESSION');
      return value;
    },
    '--interval-ms': (value) => boundedInteger(value, 50, 60000, 'INVALID_INTERVAL'),
    '--duration-ms': (value) => boundedInteger(value, 0, 86400000, 'INVALID_DURATION'),
  };
  for (let index = 0; index < args.length; index++) {
    const name = args[index];
    if (name === '--help' && args.length === 1) return { help: true };
    const parse = parsers[name];
    if (!parse || keys.has(name) || index + 1 >= args.length) throw failure('INVALID_ARGUMENTS');
    keys.add(name);
    options[
      {
        '--url': 'url',
        '--namespace': 'namespace',
        '--bots': 'bots',
        '--name-prefix': 'namePrefix',
        '--profession': 'profession',
        '--interval-ms': 'intervalMs',
        '--duration-ms': 'durationMs',
      }[name]
    ] = parse(args[++index]);
  }
  return options;
}

function cellBackground(cell) {
  return Number.isSafeInteger(cell?.背景类型) ? cell.背景类型 : CELL.WALL;
}

function allowsBotEdge(from, to, direction) {
  const background = cellBackground(to);
  return (
    from != null &&
    background !== CELL.WALL &&
    background !== CELL.LOCKED &&
    (!from.isChallengeOneWay || from.oneWayAllowedDirection === direction.key) &&
    (!to.isOneWay || to.oneWayAllowedDirection === direction.key) &&
    !from.墙壁?.[direction.exitWall] &&
    !to.墙壁?.[direction.entryWall]
  );
}

function canBotStep(map, fromX, fromY, toX, toY, occupied = null) {
  const grid = map?.序列化地牢格子,
    size = grid?.length ?? 0;
  if (toX < 0 || toY < 0 || toX >= size || toY >= size) return false;
  const direction = STEP.find(({ dx, dy }) => dx === toX - fromX && dy === toY - fromY);
  const next = cellIndex(toX, toY, size);
  return Boolean(
    direction &&
    allowsBotEdge(grid[fromY]?.[fromX], grid[toY]?.[toX], direction) &&
    !blockedItemCells(map).has(next) &&
    !occupied?.has(next)
  );
}

function canBotRescueReach(map, from, target, allowSameCell) {
  const dx = target.x - from.x,
    dy = target.y - from.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > 1) return false;
  if (dx === 0 && dy === 0) return allowSameCell;
  const grid = map?.序列化地牢格子,
    size = grid?.length ?? 0,
    source = grid?.[from.y]?.[from.x],
    destination = grid?.[target.y]?.[target.x],
    direction = dx > 0 ? 'E' : dx < 0 ? 'W' : dy > 0 ? 'S' : 'N';
  if (
    !source ||
    !destination ||
    [CELL.WALL, CELL.LOCKED].includes(cellBackground(destination)) ||
    blockedItemCells(map).has(cellIndex(target.x, target.y, size)) ||
    (source.isChallengeOneWay && source.oneWayAllowedDirection !== direction) ||
    (destination.isOneWay && destination.oneWayAllowedDirection !== direction)
  )
    return false;
  if (dx === 0 || dy === 0) {
    const edge = STEP.find((step) => step.dx === dx && step.dy === dy);
    return allowsBotEdge(source, destination, edge);
  }
  if (source.isChallengeOneWay || destination.isOneWay) return false;
  return dy > 0
    ? !source.墙壁?.下 && !destination.墙壁?.上
    : !source.墙壁?.上 && !destination.墙壁?.下;
}

function rescueApproachCells(map, fallen, allowSameCell) {
  const cells = [];
  for (const target of fallen)
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const from = { x: target.x + dx, y: target.y + dy };
        if (map.序列化地牢格子[from.y]?.[from.x] && canBotRescueReach(map, from, target, allowSameCell))
          cells.push(from);
      }
  return cells;
}

function distancesFrom(map, start, occupied) {
  const grid = map.序列化地牢格子;
  const size = grid?.length ?? 0;
  if (!size || !grid[start.y]?.[start.x]) return null;
  const blocked = blockedItemCells(map);
  const count = size * size,
    distance = new Int32Array(count).fill(-1),
    firstStep = new Uint8Array(count),
    queue = new Int32Array(count);
  let head = 0,
    tail = 0;
  const origin = cellIndex(start.x, start.y, size);
  queue[tail++] = origin;
  distance[origin] = 0;
  while (head < tail) {
    const index = queue[head++],
      x = index % size,
      y = Math.floor(index / size);
    const from = grid[y][x];
    for (let i = 0; i < STEP.length; i++) {
      const direction = STEP[i];
      const { dx, dy } = direction;
      const nx = x + dx,
        ny = y + dy,
        next = cellIndex(nx, ny, size);
      if (nx < 0 || ny < 0 || nx >= size || ny >= size || distance[next] >= 0) continue;
      if (occupied.has(next) || blocked.has(next) || !allowsBotEdge(from, grid[ny]?.[nx], direction))
        continue;
      distance[next] = distance[index] + 1;
      firstStep[next] = firstStep[index] || i + 1;
      queue[tail++] = next;
    }
  }
  return { size, distance, firstStep };
}

function routeIndex(search, x, y) {
  const size = search.size;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0 || x >= size || y >= size)
    return -1;
  return cellIndex(x, y, size);
}

function actorsAtOtherCells(state, ownId, size) {
  return new Set(
    (state.players ?? [])
      .filter((player) => player.id !== ownId && player.倒地 !== true && player.暂离 !== true)
      .map(({ x, y }) => cellIndex(x, y, size)),
  );
}

function roomTargets(map, currentRoom, visited) {
  const challengeStates = new Map((map.挑战状态列表 ?? []).map((entry) => [entry.id, entry.状态]));
  const rooms = (map.房间列表 ?? []).filter(
    (room) =>
      room &&
      Number.isSafeInteger(room.id) &&
      Number.isSafeInteger(room.x) &&
      Number.isSafeInteger(room.y) &&
      room.w > 0 &&
      room.h > 0,
  );
  const active = rooms.filter((room) => challengeStates.get(room.id)?.进行中 === true);
  if (active.length && active.some((room) => room.id === currentRoom)) return [];
  const candidates = active.length
    ? active
    : rooms.filter((room) => room.id !== currentRoom && !visited.has(room.id) && challengeStates.get(room.id)?.已完成 !== true);
  return candidates.flatMap((room) => {
    const points = [];
    for (let y = room.y; y < room.y + room.h; y++)
      for (let x = room.x; x < room.x + room.w; x++)
        if (cellBackground(map.序列化地牢格子[y]?.[x]) !== CELL.WALL) points.push({ x, y, room });
    return points;
  });
}

function liveMonsters(map) {
  return (map?.序列化怪物列表 ?? [])
    .filter((monster) => monster?.配置?.当前生命值 > 0)
    .map((monster) => ({
      x: monster.配置.x,
      y: monster.配置.y,
      hp: monster.配置.当前生命值,
      className: monster.类名,
      state: monster.配置.状态,
    }))
    .filter((monster) => Number.isSafeInteger(monster.x) && Number.isSafeInteger(monster.y));
}

const isPatrolMonster = (monster) =>
  monster?.className === '巡逻怪物' || monster?.类名 === '巡逻怪物' || monster?.类型 === '巡逻怪物';

export function createNativeAiNames({ bots, namePrefix }, runId) {
  if (!Number.isSafeInteger(bots) || bots < 1 || bots > 32 || !/^[a-f0-9]{8}$/i.test(runId))
    throw failure('INVALID_AI_IDENTITY');
  const names = Array.from({ length: bots }, (_, index) => `${namePrefix}~${runId}${index + 1}`);
  if (names.some((name) => name.length > 24) || new Set(names).size !== names.length)
    throw failure('AI_NAME_TOO_LONG');
  return names;
}

const moveAlong = ({ dx, dy }) => ({ type: 'move', dx, dy, steps: 1 });

function pathAction(search, targets) {
  if (!search) return null;
  let best = -1;
  let shortest = Infinity;
  for (const { x, y } of targets) {
    const index = routeIndex(search, x, y);
    const distance = search.distance[index];
    if (distance > 0 && distance < shortest) {
      best = index;
      shortest = distance;
    }
  }
  return best < 0 ? null : moveAlong(STEP[search.firstStep[best] - 1]);
}

function monsterApproachCells(map, monsters) {
  const grid = map.序列化地牢格子,
    result = [];
  for (const monster of monsters)
    for (const { dx, dy } of STEP) {
      const x = monster.x + dx,
        y = monster.y + dy,
        cell = grid[y]?.[x];
      if (cell && ![CELL.WALL, CELL.LOCKED].includes(cellBackground(cell))) result.push({ x, y });
    }
  return result;
}

const distanceBetween = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const friendlyMonsterClasses = new Set(['骷髅仆从', '佣兵单位', '幽灵仆从', '追踪风弹弹头', '巨人部位', '蜈蚣部位']);
const itemData = (item) => item.配置?.数据 ?? {};
const usableWeapon = (item) => item.配置?.类型 === '武器' &&
  !(itemData(item).冷却剩余 > 0) && !(itemData(item).耐久 <= 0) &&
  !['钩索', '磁铁', '神偷手', '冲撞牛角', '狙击金币枪'].includes(item.类名);

function clearAttackLine(map, from, target) {
  const steps = Math.max(Math.abs(target.x - from.x), Math.abs(target.y - from.y));
  let x = from.x, y = from.y;
  for (let index = 1; index <= steps; index++) {
    const nx = Math.round(from.x + (target.x - from.x) * index / steps),
      ny = Math.round(from.y + (target.y - from.y) * index / steps);
    if (nx !== x && !canBotStep(map, x, y, nx, y)) return false;
    if (ny !== y && !canBotStep(map, nx, y, nx, ny)) return false;
    x = nx; y = ny;
  }
  return true;
}

// Only cells with a short legal approach count as formation positions. Reverse
// the edges so that one-way doors allow support from outside, not the reverse.
function approachDistances(map, leader, size) {
  const distances = new Map([[cellIndex(leader.x, leader.y, size), 0]]);
  const queue = [leader];
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    const distance = distances.get(cellIndex(x, y, size));
    if (distance === 4) continue;
    for (const { dx, dy } of STEP) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const index = cellIndex(nx, ny, size);
      if (distances.has(index) || [CELL.WALL, CELL.LOCKED].includes(cellBackground(map.序列化地牢格子[ny]?.[nx])))
        continue;
      if (!canBotStep(map, nx, ny, x, y)) continue;
      distances.set(index, distance + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return distances;
}

function followParty(map, position, humans, search, occupied, memory) {
  if (!search) return null;
  const leader = humans.slice().sort((a, b) => distanceBetween(a, position) - distanceBetween(b, position))[0];
  if (!leader) return null;
  const previous = memory?.humans?.get(leader.id),
    heading = previous && { x: Math.sign(leader.x - previous.x), y: Math.sign(leader.y - previous.y) };
  if (memory) memory.humans = new Map(humans.map((human) => [human.id, { x: human.x, y: human.y }]));
  const degree = (point) => STEP.filter(({ dx, dy }) =>
    canBotStep(map, point.x, point.y, point.x + dx, point.y + dy),
  ).length;
  const approaches = approachDistances(map, leader, search.size);
  const distanceToLeader = approaches.get(cellIndex(position.x, position.y, search.size)) ?? Infinity;
  const nearby = distanceToLeader <= 3;
  // Never stop on a gate or beside the human in a narrow passage. Prefer the side/back
  // of the party and room interiors, leaving the next step and entrance clear.
  if (nearby && distanceToLeader >= 2 && degree(position) >= 3 &&
      cellBackground(map.序列化地牢格子[position.y]?.[position.x]) !== 3) return null;
  let best = null;
  for (let y = Math.max(0, leader.y - 4); y <= leader.y + 4; y++)
    for (let x = Math.max(0, leader.x - 4); x <= leader.x + 4; x++) {
      const index = routeIndex(search, x, y);
      const point = { x, y }, distance = approaches.get(index);
      if (!distance || distance < 2 || (distanceToLeader <= 4 && distance >= 4)) continue;
      const routeDistance = search.distance[index];
      if (!(routeDistance > 0) || occupied.has(index)) continue;
      const openness = degree(point),
        forward = heading ? (x - leader.x) * heading.x + (y - leader.y) * heading.y : 0,
        score = routeDistance + (openness < 3 ? 8 : 0) + (forward > 0 ? 6 : 0) +
          (cellBackground(map.序列化地牢格子[y]?.[x]) === 3 ? 8 : 0);
      if (!best || score < best.score) best = { score, step: STEP[search.firstStep[index] - 1] };
    }
  if (!best) return nearby ? null : pathAction(search, monsterApproachCells(map, humans));
  return moveAlong(best.step);
}

function isStairCell(map, { x, y }) {
  const kind = map.序列化地牢格子[y]?.[x]?.类型;
  return kind === CELL.DOWNSTAIRS || kind === CELL.UPSTAIRS;
}

function stairApproachCells(stair) {
  const points = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      if (dx !== 0 || dy !== 0) points.push({ x: stair.x + dx, y: stair.y + dy });
  return points;
}

/** Pure policy over the server's last public snapshot. The server still decides every action. */
export function planNativeAiAction(
  state,
  playerId,
  { botNames = new Set(), memory = null, partyWalkThrough = false } = {},
) {
  const self = state?.self,
    floor = state?.floor?.地图数据;
  if (!self || self.downed || !(self.attributes?.当前生命值 > 0) || !floor) return null;
  const position = self.position,
    map = floor,
    others = (state.players ?? []).filter((player) => player.id !== playerId && player.暂离 !== true),
    rescue = others
      .filter((player) =>
        player.倒地 === true &&
        isAdjacentRescuePosition(position, player, partyWalkThrough) &&
        canBotRescueReach(map, position, player, partyWalkThrough),
      )
      .sort((a, b) => distanceBetween(a, position) - distanceBetween(b, position) || a.id.localeCompare(b.id))[0];
  if (self.attributes.允许移动 > 0) return null;
  if (rescue) return { type: 'interact' };
  const equipment = new Set((self.equipment ?? []).map((entry) => entry.id)),
    inventory = new Set(self.inventory ?? []),
    carried = (self.items ?? []).filter((item) => inventory.has(item.唯一标识符串)),
    weaponEquipped = (self.items ?? []).some((item) => equipment.has(item.唯一标识符串) && item.配置.类型 === '武器');
  if (!weaponEquipped && equipment.size < (self.equipmentCapacity ?? 6)) {
    const weapon = carried.find(usableWeapon);
    if (weapon) return { type: 'equip', id: weapon.唯一标识符串, equipped: true };
  }
  const maxHealth = self.attributes.生命值 ?? 100 + (self.attributes.最大生命值加成 ?? 0);
  if (self.attributes.当前生命值 < maxHealth * 0.55) {
    const potion = carried.find((item) => item.类名 === '治疗药水');
    if (potion) return { type: 'useItem', id: potion.唯一标识符串 };
  }
  if (!(self.items ?? []).some((item) => equipment.has(item.唯一标识符串) && item.配置.类型 === '防具')) {
    const armor = carried.find((item) => item.配置.类型 === '防具' && !equipment.has(item.唯一标识符串));
    if (armor && equipment.size < (self.equipmentCapacity ?? 6))
      return { type: 'equip', id: armor.唯一标识符串, equipped: true };
  }

  const roomId = map.房间地图?.[position.y]?.[position.x],
    currentRoom = map.房间列表?.find((room) => room.id === roomId),
    humans = others.filter(
      (player) => !botNames.has(player.id) && !isNativeAiName(player.id) && player.倒地 !== true,
    ),
    challenge = (map.挑战状态列表 ?? []).find(
      (entry) => entry.id === roomId && entry.状态?.进行中 === true,
    ),
    allLivingMonsters = liveMonsters(map),
    livingMonsters = allLivingMonsters.filter((monster) =>
      !isPatrolMonster(monster) && !friendlyMonsterClasses.has(monster.className)),
    size = map.序列化地牢格子?.length ?? 0,
    occupied = actorsAtOtherCells(state, playerId, size);
  // Patrols still occupy their actual cells, but are never selected as AI combat targets.
  for (const monster of allLivingMonsters) occupied.add(cellIndex(monster.x, monster.y, size));
  const nearby = livingMonsters.filter((monster) => distanceBetween(monster, position) <= 1);
  const activePage = self.equipmentPage ?? 0;
  let switchTo = null;
  for (const weapon of self.items ?? []) {
    if (!equipment.has(weapon.唯一标识符串) || !usableWeapon(weapon)) continue;
    const range = Math.max(1, Number(itemData(weapon).攻击范围) || 1);
    if (!livingMonsters.some((monster) =>
      distanceBetween(monster, position) <= range && clearAttackLine(map, position, monster))) continue;
    const slot = self.equipment.find((entry) => entry.id === weapon.唯一标识符串).slot;
    const page = self.equipmentPageSize > 0 && slot > 0
      ? Math.floor((slot - 1) / self.equipmentPageSize) : activePage;
    if (page === activePage) return { type: 'useItem', id: weapon.唯一标识符串, mode: 'equipment' };
    if (page < (self.equipmentPageLimit ?? Infinity) && slot <= (self.inventoryCapacity ?? Infinity))
      switchTo ??= page;
  }
  if (switchTo !== null) return { type: 'switchPage', dir: Math.sign(switchTo - activePage) };
  if (!weaponEquipped && !isStairCell(map, position) &&
      nearby.some((monster) => clearAttackLine(map, position, monster))) return { type: 'interact' };
  const search = distancesFrom(map, position, occupied);
  const fallen = others.filter((player) => player.倒地 === true),
    rescueRoute = pathAction(search, rescueApproachCells(map, fallen, partyWalkThrough));
  if (rescueRoute) return rescueRoute;
  if (
    humans.length &&
    !humans.some((player) => Math.abs(player.x - position.x) + Math.abs(player.y - position.y) <= 2)
  ) {
    const follow = followParty(map, position, humans, search, occupied, memory);
    if (follow) return follow;
  }
  if (challenge) {
    const monsters = (challenge.状态.波次内怪物 ?? [])
      .map((reference) => Number(reference.slice(3)))
      .map((index) => map.序列化怪物列表?.[index])
      .filter((monster) => monster?.配置?.当前生命值 > 0 && !isPatrolMonster(monster))
      .map((monster) => ({ ...monster.配置, className: monster.类名 }));
    const nearby = monsters
      .map((monster) => ({ monster, distance: Math.abs(monster.x - position.x) + Math.abs(monster.y - position.y) }))
      .sort((a, b) => a.distance - b.distance)[0];
    if (nearby?.distance <= 1) return null;
    if (monsters.length) {
      return pathAction(search, monsterApproachCells(map, monsters));
    }
    return null;
  }
  const currentMonsters = livingMonsters.filter((monster) =>
    humans.length
      ? humans.some((player) => Math.abs(monster.x - player.x) + Math.abs(monster.y - player.y) <= 2)
      : map.房间地图?.[monster.y]?.[monster.x] === roomId ||
        Math.abs(monster.x - position.x) + Math.abs(monster.y - position.y) <= 3,
  );
  const combatRoute = pathAction(search, monsterApproachCells(map, currentMonsters));
  if (combatRoute) return combatRoute;
  const leaderAtStairs = humans.find((human) => isStairCell(map, human));
  if (leaderAtStairs) {
    if (Math.max(Math.abs(position.x - leaderAtStairs.x), Math.abs(position.y - leaderAtStairs.y)) <= 1)
      return null;
    const approach = pathAction(search, stairApproachCells(leaderAtStairs));
    if (approach) return approach;
  }
  if (self.attributes.当前生命值 < (self.attributes.生命值 ?? 100 + (self.attributes.最大生命值加成 ?? 0)) * 0.35) {
    const potion = carried.find((item) => item.类名 === '治疗药水');
    return potion ? { type: 'useItem', id: potion.唯一标识符串 } : { type: 'wait', rest: true };
  }
  // Stay with the human party when present; a bot-only group explores independently.
  if (humans.length) {
    const nearbyLoot = (map.序列化地上物品 ?? []).filter((item) =>
      item.配置.能否拾起 === true && item.配置.是否被丢弃 !== true &&
      humans.some((human) => distanceBetween(human, item.配置) <= 4) &&
      distanceBetween(position, item.配置) <= 3);
    const collect = pathAction(search, nearbyLoot.map((item) => item.配置));
    if (collect) return collect;
    return followParty(map, position, humans, search, occupied, memory);
  }
  if (!weaponEquipped) {
    const loot = (map.序列化地上物品 ?? []).filter((item) => item.配置.类型 === '武器' &&
      map.房间地图?.[item.配置.y]?.[item.配置.x] === roomId);
    const route = pathAction(search, loot.map((item) => item.配置));
    if (route) return route;
  }
  const visited = new Set(self.exploration?.visitedRooms ?? []),
    rooms = roomTargets(map, currentRoom?.id ?? roomId, visited),
    support = pathAction(search, rooms);
  if (support) return support;
  const combat = pathAction(search, monsterApproachCells(map, livingMonsters));
  if (combat) return combat;
  const stairs = [];
  for (let y = 0; y < map.序列化地牢格子.length; y++)
    for (let x = 0; x < map.序列化地牢格子[y].length; x++)
      if (map.序列化地牢格子[y][x]?.类型 === CELL.DOWNSTAIRS) stairs.push({ x, y });
  if (stairs.some((cell) => cell.x === position.x && cell.y === position.y)) return { type: 'interact' };
  const exit = pathAction(search, stairs);
  if (exit) return exit;
  const options = STEP.filter(({ dx, dy }) =>
    canBotStep(map, position.x, position.y, position.x + dx, position.y + dy, occupied),
  );
  if (!options.length) return null;
  const choice = options[(state.self.statistics?.totalTurns ?? 0) % options.length];
  return { type: 'move', dx: choice.dx, dy: choice.dy, steps: 1 };
}

function mergeWorld(bot, world) {
  const map = bot.state?.floor?.地图数据;
  if (!map) return;
  for (const patch of world.脏单元格 ?? []) {
    const row = map.序列化地牢格子?.[patch.y];
    if (row && patch.x >= 0 && patch.x < row.length) row[patch.x] = patch.单元格;
    map.序列化地上物品 = (map.序列化地上物品 ?? []).filter(
      (item) => item.配置.x !== patch.x || item.配置.y !== patch.y,
    );
    if (patch.物品) map.序列化地上物品.push(patch.物品);
  }
  if (world.活跃怪物) map.序列化怪物列表 = world.活跃怪物;
  if (world.挑战状态列表) map.挑战状态列表 = world.挑战状态列表;
  if (world.开关) map.开关 = world.开关;
}

/** Keep the latest real dialog until it can be handled after the previous action settles. */
export function planNativeAiUiAction(view) {
  if (!view || view.closed) return null;
  if (['teamRecovery', 'teamRestart'].includes(view.type))
    return view.canRespawn === true && !view.accepted
      ? { type: 'confirmAction', action: view.type, data: {
          sessionId: view.sessionId, proposalRevision: view.proposalRevision, accept: true,
        } }
      : null;
  if (view.type === 'upgrade')
    return view.selected == null && view.choices?.[0]
      ? { type: 'finishUpgrade', sessionId: view.sessionId, choiceId: view.choices[0].choiceId }
      : null;
  if (view.type === 'dialogue') {
    return { type: 'confirmAction', action: 'dialogue', data: {
      sessionId: view.sessionId, stepRevision: view.stepRevision, accept: false,
    } };
  }
  if (view.type === 'challengeStone')
    return view.phase === 'active' ? null : {
      type: 'confirmAction', action: 'challengeStone', data: {
        sessionId: view.sessionId, stepRevision: view.stepRevision, accept: view.phase === 'result',
      },
    };
  if (view.type === 'feeNpc')
    return { type: 'confirmAction', action: view.type, data: {
      sessionId: view.sessionId, stepRevision: view.stepRevision, accept: false,
    } };
  const dismiss = {
    placement: { accept: false },
    pet: { cancel: true },
    scroll: { cancel: true },
    warpGate: { accept: false },
    shop: { accept: false },
    repair: { accept: false },
    wishingWell: { accept: false },
    altar: { accept: false },
    shrine: { accept: false },
    cleansingStone: { accept: false },
  }[view.type];
  if (dismiss)
    return { type: 'confirmAction', action: view.type, data: { sessionId: view.sessionId, ...dismiss } };
  return null;
}

/** The human confirms their gift. AI never offers its own carried equipment or supplies. */
export function planNativeAiTradeResponse(view) {
  if (view?.type === 'trade') {
    if (view.closed !== false || typeof view.offerId !== 'string' || !Number.isSafeInteger(view.offerRevision))
      return null;
    const own = view.sides?.find((side) => side.id === view.you),
      peer = view.sides?.find((side) => side.id !== view.you);
    const gift = own?.items?.length === 0 && peer?.items?.length > 0;
    if (gift && own.accepted) return null;
    return { type: 'tradeRespond', offerId: view.offerId, offerRevision: view.offerRevision, accept: gift };
  }
  return view?.offerId != null
    ? { type: 'tradeRespond', offerId: view.offerId, accept: false }
    : null;
}

function requestBotResync(bot, reason) {
  if (bot.resyncing || !bot.socket.connected) return;
  bot.resyncing = true;
  bot.synced = false;
  bot.metrics.resyncs++;
  bot.socket.emit('requestResync', { fromRevision: null });
  bot.onMetric({ event: 'resync', bot: bot.name, reason });
}

function makeBot({ url, namespace, name, profession, intervalMs, botNames, onMetric }) {
  let resolveReady,
    rejectReady;
  const readyPromise = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  const bot = {
    name,
    profession,
    socket: null,
    state: null,
    revision: null,
    seq: 0,
    synced: false,
    busy: false,
    resyncing: false,
    ui: new Map(),
    tradeRequests: new Map(),
    attemptedUi: new Set(),
    navigationMemory: {},
    nextActionAt: 0,
    onMetric,
    capabilities: new Set(),
    pending: new Map(),
    metrics: { actions: 0, accepted: 0, rejected: 0, updates: 0, snapshots: 0, resyncs: 0, timeouts: 0, disconnects: 0, moved: 0, rejectionCodes: {}, rtt: [], startedAt: Date.now() },
  };
  const endpoint = url.replace(/\/$/, '') + (namespace === '/' ? '/' : namespace);
  bot.socket = io(endpoint, {
    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    timeout: 20000,
    query: { name },
    auth: {
      sessionResume: SESSION_RESUME_CAPABILITY,
      nameResume: NAME_RESUME_CAPABILITY,
      professionSelection: PROFESSION_SELECTION_CAPABILITY,
    },
  });
  bot.socket.on('sessionWelcome', (data) => {
    if (Number.isSafeInteger(data?.lastSeq)) bot.seq = Math.max(bot.seq, data.lastSeq);
  });
  bot.socket.on('characterCreation', (data) => {
    if (data?.protocol === 2 && typeof data.requestId === 'string')
      bot.socket.emit('chooseProfession', { protocol: 2, requestId: data.requestId, profession });
  });
  bot.socket.on('serverCapabilities', (data) => {
    if (data?.protocol !== 2 || !Array.isArray(data.capabilities)) return;
    bot.capabilities = new Set(data.capabilities);
    if (!bot.capabilities.has('state-bundle-v1')) {
      rejectReady(failure('STATE_BUNDLE_REQUIRED'));
      return;
    }
    bot.socket.emit('clientCapabilities', {
      protocol: 2,
      capabilities: data.capabilities,
      ...(bot.capabilities.has(COMPACT_MONSTERS_CAPABILITY) ? { compactMonsters: true } : {}),
    });
  });
  bot.socket.on('stateSnapshot', (data) => {
    if (!Number.isSafeInteger(data?.rev) || !data.self || !data.floor) return;
    if (bot.synced && data.rev < bot.revision) return;
    if (bot.state && data.floor.层数 !== bot.state.floor.层数) bot.ui.clear();
    bot.state = data;
    bot.revision = data.rev;
    bot.synced = true;
    bot.resyncing = false;
    bot.ui.clear();
    bot.tradeRequests.clear();
    bot.attemptedUi.clear();
    bot.metrics.snapshots++;
    resolveReady(bot);
  });
  bot.socket.on('stateUpdate', (data) => {
    if (!bot.synced || !bot.state || data.rev <= bot.revision) return;
    if (data.rev !== bot.revision + 1) { requestBotResync(bot, 'revision-gap'); return; }
    let world = data.world;
    if (world?.活跃怪物 && bot.capabilities.has(COMPACT_MONSTERS_CAPABILITY)) {
      try {
        world = {
          ...world,
          活跃怪物: resolveCompactMonsterSlots(world.活跃怪物, bot.state.floor.地图数据.序列化怪物列表),
        };
      } catch {
        requestBotResync(bot, 'monster-slots');
        return;
      }
    }
    if (data.self?.position && (data.self.position.x !== bot.state.self.position.x || data.self.position.y !== bot.state.self.position.y))
      bot.metrics.moved++;
    if (data.self) bot.state.self = { ...bot.state.self, ...data.self };
    if (data.players) bot.state.players = data.players;
    if (world) mergeWorld(bot, world);
    bot.revision = data.rev;
    bot.state.rev = data.rev;
    bot.metrics.updates++;
  });
  const receiveView = (data) => {
    if (typeof data?.type !== 'string' || typeof data.sessionId !== 'string') return;
    // The active stone card only displays wave progress. It never blocks gameplay.
    if (data.closed || (data.type === 'challengeStone' && data.phase === 'active')) {
      if (bot.ui.get(data.type)?.sessionId === data.sessionId) bot.ui.delete(data.type);
    } else bot.ui.set(data.type, data);
  };
  bot.socket.on('openUI', receiveView);
  bot.socket.on('openConfirm', receiveView);
  bot.socket.on('startUpgradePhase', receiveView);
  bot.socket.on('tradeRequest', (data) => {
    if (data?.type === 'trade' && data.you !== bot.state?.玩家ID) return;
    if (data?.closed) {
      bot.tradeRequests.delete(String(data.offerId));
      return;
    }
    const action = planNativeAiTradeResponse(data);
    if (!action) return;
    const key = String(action.offerId);
    if (bot.tradeRequests.size < 16 || bot.tradeRequests.has(key))
      bot.tradeRequests.set(key, action);
  });
  bot.socket.on('resyncRequired', (data) => requestBotResync(bot, data?.reason ?? 'server'));
  bot.socket.on('actionAck', (data) => settleBotAction(bot, data, true, onMetric));
  bot.socket.on('actionRejected', (data) => settleBotAction(bot, data, false, onMetric));
  bot.socket.on('sessionError', (data) => {
    const error = failure(data?.code ?? 'SESSION_ERROR');
    if (!bot.synced) rejectReady(error);
    onMetric({ event: 'sessionError', bot: name, code: error.code });
  });
  bot.socket.on('connect_error', (error) => {
    onMetric({ event: 'connecting', bot: name, message: error.message });
  });
  bot.socket.on('disconnect', () => {
    bot.synced = false;
    bot.busy = false;
    bot.resyncing = false;
    bot.metrics.disconnects++;
    bot.ui.clear();
    bot.tradeRequests.clear();
    bot.attemptedUi.clear();
    for (const pending of bot.pending.values()) clearTimeout(pending.timer);
    bot.pending.clear();
  });
  bot.readyTimer = setTimeout(() => rejectReady(failure('AI_CLIENT_READY_TIMEOUT')), 90000);
  bot.readyTimer.unref?.();
  bot.readyPromise = readyPromise.finally(() => clearTimeout(bot.readyTimer));
  bot.interval = setInterval(() => {
    if (!bot.synced || bot.busy || !bot.state || Date.now() < bot.nextActionAt) return;
    for (const [offerId, action] of bot.tradeRequests) {
      if (!sendBotAction(bot, action)) continue;
      const pending = bot.pending.get(bot.seq);
      if (pending) pending.tradeOfferId = offerId;
      return;
    }
    for (const view of bot.ui.values()) {
      const action = planNativeAiUiAction(view), key = JSON.stringify(action);
      if (action && !bot.attemptedUi.has(key) && sendBotAction(bot, action, key)) {
        bot.attemptedUi.add(key);
        if (bot.attemptedUi.size > 128) bot.attemptedUi.delete(bot.attemptedUi.values().next().value);
        return;
      }
    }
    if (bot.ui.size) return;
    const action = planNativeAiAction(bot.state, bot.state.玩家ID, {
      botNames,
      memory: bot.navigationMemory,
      partyWalkThrough: bot.capabilities.has(PARTY_WALK_THROUGH_CAPABILITY),
    });
    if (action) sendBotAction(bot, action);
  }, intervalMs);
  bot.interval.unref?.();
  return bot;
}

function settleBotAction(bot, data, accepted, onMetric) {
  const pending = bot.pending.get(data?.seq);
  if (!pending) return;
  clearTimeout(pending.timer);
  bot.pending.delete(data.seq);
  bot.busy = false;
  const rttMs = Date.now() - pending.startedAt;
  bot.metrics.rtt.push(rttMs);
  if (bot.metrics.rtt.length > 512) bot.metrics.rtt.shift();
  bot.metrics.actions++;
  bot.metrics[accepted ? 'accepted' : 'rejected']++;
  if (!accepted) {
    const code = data?.code ?? 'UNKNOWN';
    bot.metrics.rejectionCodes[code] = (bot.metrics.rejectionCodes[code] ?? 0) + 1;
    if (pending.uiKey) bot.attemptedUi.delete(pending.uiKey);
    bot.nextActionAt = Date.now() + 500;
    if (code.startsWith('STALE_') || code === 'NOT_READY') requestBotResync(bot, code);
  }
  if (
    pending.tradeOfferId &&
    (accepted || data?.code !== 'BUSY') &&
    bot.tradeRequests.get(pending.tradeOfferId) === pending.action
  )
    bot.tradeRequests.delete(pending.tradeOfferId);
  onMetric({ event: accepted ? 'actionAck' : 'actionRejected', bot: bot.name, action: pending.action.type, code: data?.code, rttMs });
}

function sendBotAction(bot, action, uiKey = null) {
  if (!bot.socket.connected || !bot.synced || bot.busy || !Number.isSafeInteger(bot.revision)) return false;
  const seq = ++bot.seq,
    startedAt = Date.now(),
    payload = { ...action, protocol: 2, seq, ackRev: bot.revision };
  bot.busy = true;
  const timer = setTimeout(() => {
    if (!bot.pending.has(seq)) return;
    bot.pending.delete(seq);
    bot.busy = false;
    bot.metrics.timeouts++;
    if (uiKey) bot.attemptedUi.delete(uiKey);
    requestBotResync(bot, 'action-timeout');
  }, 15000);
  timer.unref?.();
  bot.pending.set(seq, { action, uiKey, startedAt, timer });
  bot.socket.emit('playerAction', payload);
  return true;
}

function percentile(values, portion) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * portion))];
}

function reportBot(bot) {
  const metrics = bot.metrics,
    elapsedMs = Date.now() - metrics.startedAt;
  return {
    name: bot.name,
    profession: bot.profession,
    actions: metrics.actions,
    accepted: metrics.accepted,
    rejected: metrics.rejected,
    stateUpdates: metrics.updates,
    snapshots: metrics.snapshots,
    movementUpdates: metrics.moved,
    worldTurns: bot.state?.self?.statistics?.totalTurns ?? null,
    resyncs: metrics.resyncs,
    timeouts: metrics.timeouts,
    disconnects: metrics.disconnects,
    rejectionCodes: metrics.rejectionCodes,
    actionsPerSecond: Number((metrics.actions / Math.max(1, elapsedMs) * 1000).toFixed(2)),
    ackRttMs: { p50: percentile(metrics.rtt, 0.5), p95: percentile(metrics.rtt, 0.95), max: metrics.rtt.length ? Math.max(...metrics.rtt) : null },
    floor: bot.state?.floor?.层数 ?? null,
    position: bot.state?.self?.position ?? null,
    health: bot.state?.self?.attributes?.当前生命值 ?? null,
  };
}

export async function runNativeAiPlayers(options, { onMetric = () => {}, signal = null } = {}) {
  if (options?.help) return { help: usage };
  const runId = randomBytes(4).toString('hex'),
    names = createNativeAiNames(options, runId),
    botNames = new Set(names),
    bots = [];
  let durationTimer = null,
    stop;
  const stopped = new Promise((resolveStopped) => { stop = resolveStopped; }),
    abortHandler = () => stop('signal');
  signal?.addEventListener('abort', abortHandler, { once: true });
  if (signal?.aborted) abortHandler();
  try {
    for (let index = 1; index <= options.bots; index++) {
      if (signal?.aborted) break;
      const name = names[index - 1];
      const bot = makeBot({ ...options, name, botNames, onMetric });
      bots.push(bot);
      if (!(await Promise.race([bot.readyPromise.then(() => true), stopped.then(() => false)])))
        return { bots: bots.map(reportBot) };
    }
    if (signal?.aborted) return { bots: bots.map(reportBot) };
    onMetric({ event: 'ready', bots: bots.length, url: options.url, namespace: options.namespace });
    if (options.durationMs > 0)
      durationTimer = setTimeout(() => stop('duration'), options.durationMs);
    onMetric({ event: 'stopping', reason: await stopped });
    return { bots: bots.map(reportBot) };
  } finally {
    if (durationTimer) clearTimeout(durationTimer);
    signal?.removeEventListener('abort', abortHandler);
    for (const bot of bots) {
      clearInterval(bot.interval);
      clearTimeout(bot.readyTimer);
      for (const pending of bot.pending.values()) clearTimeout(pending.timer);
      // Normal disconnect retains each nickname for a later run, like closing a human client.
      bot.socket.disconnect();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const options = parseNativeAiArguments(process.argv.slice(2));
    if (options.help) console.log(usage);
    else {
      const controller = new AbortController();
      const stop = () => controller.abort();
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
      console.log(`外置 AI 队伍启动中: ${options.bots} 名玩家 -> ${options.url}${options.namespace}`);
      const result = await runNativeAiPlayers(options, {
        signal: controller.signal,
        onMetric: (metric) => {
          if (metric.event === 'ready') console.log(`已全部进入游戏: ${metric.bots} 名 AI 玩家`);
          if (metric.event === 'sessionError') console.error(`${metric.bot}: ${metric.code}`);
        },
      });
      console.log(JSON.stringify({ event: 'ai-playability-summary', ...result }, null, 2));
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
    }
  } catch (error) {
    console.error(`AI 客户端启动失败: ${error?.code ?? error?.message ?? String(error)}`);
    process.exitCode = 1;
  }
}
