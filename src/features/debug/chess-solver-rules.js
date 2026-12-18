function invoke(rule, args = []) {
  return Reflect.apply(rule, undefined, args);
}

export function getCurrentPuzzleRoom(actor, ports) {
  if (!actor?.position || !ports.world.getRoomMap() || !ports.world.getRooms()) {
    return { 房间: null, 原因: '缺少全局变量：玩家/房间地图/房间列表' };
  }
  const 房间地图 = ports.world.getRoomMap();
  const 房间列表 = ports.world.getRooms();
  const 房间ID = 房间地图?.[actor.position.y]?.[actor.position.x];
  if (房间ID == null || 房间ID === -1) return { 房间: null, 原因: '玩家不在任何房间中' };
  const 房间 = 房间列表.find((r) => r.id === 房间ID) || 房间列表[房间ID];
  if (!房间) return { 房间: null, 原因: '房间不存在' };
  if (房间.类型 !== '隐藏解谜棋盘') return { 房间: null, 原因: '当前房间不是隐藏解谜棋盘' };
  return { 房间 };
}

export function collectRoomPieces(ports, 房间) {
  const 列表 = [];
  const 棋子类型 = ports.types.getChessPiece();
  const 地牢 = ports.world.getDungeon();
  const 物品类型 = ports.data.getItemCellType();
  for (let y = 房间.y; y < 房间.y + 房间.h; y++) {
    for (let x = 房间.x; x < 房间.x + 房间.w; x++) {
      const cell = 地牢?.[y]?.[x];
      if (!cell) continue;
      if (cell.类型 === 物品类型 && cell.关联物品 instanceof 棋子类型 && cell.关联物品.堆叠数量 === 1)
        列表.push(cell.关联物品);
    }
  }
  return 列表;
}

export function collectInventoryPieceClasses(actor, ports, 最多数量 = Infinity) {
  const 结果类 = [];
  let 剩余 = Number.isFinite(最多数量) ? Math.max(0, Math.floor(最多数量)) : Infinity;
  const 背包 = actor?.inventory;
  if (!背包 || 剩余 === 0) return 结果类;

  const 条目 = [];
  const iter = typeof 背包.values === 'function' ? 背包.values() : Object.values(背包 || {});
  for (const 物 of iter) {
    const 物品 = 物?.value || 物;
    if (!(物品 instanceof ports.types.getChessPiece())) continue;
    const 数量 = Math.max(0, 物品.堆叠数量 | 0);
    if (数量 <= 0) continue;
    条目.push({ 类: 物品.constructor, 数量 });
  }

  const difficulty = ports.rules.getPieceDifficulty;
  条目.sort((a, b) => invoke(difficulty(), [b.类]) - invoke(difficulty(), [a.类]));
  for (const e of 条目) {
    if (剩余 <= 0) break;
    const take = Math.min(e.数量, 剩余);
    for (let i = 0; i < take; i++) 结果类.push(e.类);
    剩余 -= take;
  }
  return 结果类;
}

export function solveBoardLayout(ports, 宽, 高, 棋子类数组, 超时毫秒 = 10000) {
  const now = ports.platform.getNow();
  const 开始 = now();
  const 超时 = () => now() - 开始 > 超时毫秒;
  const 棋盘 = Array.from({ length: 高 }, () => Array(宽).fill(0));
  const 中心序 = invoke(ports.rules.getCenterSequence(), [宽, 高]);
  const 待放 = 棋子类数组.slice();
  const 放置 = [];

  function 选取下一棋子与域() {
    let 最佳索引 = -1;
    let 最佳域 = null;
    for (let i = 0; i < 待放.length; i++) {
      const 类 = 待放[i];
      const 域 = [];
      for (let k = 0; k < 中心序.length; k++) {
        const { x, y } = 中心序[k];
        if (!棋盘[y][x] && invoke(ports.rules.getCanPlace(), [x, y, 类, 棋盘])) 域.push({ x, y });
      }
      if (!最佳域 || 域.length < 最佳域.length) {
        最佳域 = 域;
        最佳索引 = i;
        if (最佳域.length === 0) break;
      }
    }
    return { 索引: 最佳索引, 域: 最佳域 };
  }

  function 回溯() {
    if (超时()) return false;
    if (待放.length === 0) return true;
    const { 索引, 域 } = 选取下一棋子与域();
    if (索引 < 0 || !域 || 域.length === 0) return false;
    const 类 = 待放[索引];
    for (let i = 0; i < 域.length; i++) {
      const { x, y } = 域[i];
      const 实例 = new 类({});
      棋盘[y][x] = 实例;
      放置.push({ 类, x, y, 图标: 实例.图标 || '?', 名称: 实例.名称 || 实例.constructor?.name || '棋子' });
      const 保存 = 待放.splice(索引, 1)[0];
      const ok = 回溯();
      if (ok) return true;
      待放.splice(索引, 0, 保存);
      放置.pop();
      棋盘[y][x] = 0;
      if (超时()) return false;
    }
    return false;
  }

  return { 成功: 回溯(), 放置, 宽, 高 };
}

export function generateCenterFirstCellSequence(宽, 高) {
  const 列表 = [];
  const cx = (宽 - 1) / 2;
  const cy = (高 - 1) / 2;
  for (let y = 0; y < 高; y++) {
    for (let x = 0; x < 宽; x++) {
      const dx = x - cx;
      const dy = y - cy;
      列表.push({ x, y, k: -(dx * dx + dy * dy) });
    }
  }
  列表.sort((a, b) => b.k - a.k);
  return 列表;
}

export function pieceDifficulty(ports, 实例或类) {
  const C = typeof 实例或类 === 'function' ? 实例或类 : 实例或类?.constructor;
  if (!C) return 1;
  if (C === ports.types.getRook()) return 4.0;
  if (C === ports.types.getCannon()) return 3.6;
  if (C === ports.types.getBishop()) return 3.2;
  if (C === ports.types.getKnight()) return 2.2;
  return 1.0;
}

export function printBoardSolution(ports, 房间, 解) {
  const { 宽, 高, 放置 } = 解;
  const 网格 = Array.from({ length: 高 }, () => Array(宽).fill('·'));
  for (const p of 放置) 网格[p.y][p.x] = p.图标 || '?';
  const 行文本 = 网格.map((row) => row.join(' '));
  for (let y = 0; y < 行文本.length; y++)
    ports.console.log(`${y.toString().padStart(2, ' ')} | ${行文本[y]}`);
  let x坐标行 = '   | ';
  for (let x = 0; x < 宽; x++) x坐标行 += `${x} `;
  ports.console.log(x坐标行);
}

export function solveCurrentPuzzle(actor, ports, 选项 = {}) {
  const { 超时毫秒 = 10000, 打印网格 = true, 打印明细 = true } = 选项;
  const 房间信息 = invoke(ports.rules.getCurrentRoom(), [actor]);
  if (!房间信息.房间) {
    ports.console.warn(房间信息.原因 || '未找到有效的谜题房间');
    return { 成功: false, 消息: 房间信息.原因 || '未在谜题房间内' };
  }
  const 房间 = 房间信息.房间;
  const 宽 = 房间.w;
  const 高 = 房间.h;
  const 目标数量 = 房间.棋子数量 || 0;
  const 房间棋子 = invoke(ports.rules.getRoomPieces(), [房间]);
  const 房间类 = 房间棋子.map((it) => it.constructor);
  const 缺口 = Math.max(0, 目标数量 - 房间类.length);
  const 背包类 = invoke(ports.rules.getInventoryPieces(), [actor, 缺口]);
  const 可用类 = 房间类.concat(背包类);
  if (可用类.length < 目标数量) {
    ports.console.warn(
      `可用棋子不足：需要 ${目标数量}，当前仅有 ${可用类.length}（房间 ${房间类.length} + 背包 ${背包类.length}）。`,
    );
    ports.console.warn('仍尝试用当前可用棋子数量进行求解（可能无法触发解谜成功判定）...');
  }
  const difficulty = ports.rules.getPieceDifficulty;
  可用类.sort((a, b) => invoke(difficulty(), [b]) - invoke(difficulty(), [a]));
  const 求解棋子类数组 = 可用类.slice(0, Math.min(目标数量, 可用类.length));
  const 解 = invoke(ports.rules.getSolveBoard(), [宽, 高, 求解棋子类数组, 超时毫秒]);
  if (!解.成功) {
    ports.console.warn('未在时限内找到解。');
    return { 成功: false, 消息: '未找到解或超时', 详情: 解 };
  }
  if (打印网格) invoke(ports.rules.getPrintBoard(), [房间, 解]);
  if (打印明细) {
    const 列表 = 解.放置.map((p) => ({
      图标: p.图标,
      名称: p.名称,
      相对x: p.x,
      相对y: p.y,
      绝对x: 房间.x + p.x,
      绝对y: 房间.y + p.y,
    }));
    ports.console.table(列表);
  }
  return { 成功: true, 房间, 方案: 解 };
}
