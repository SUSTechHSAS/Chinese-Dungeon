import {
  collectInventoryPieceClasses,
  collectRoomPieces,
  generateCenterFirstCellSequence,
  getCurrentPuzzleRoom,
  pieceDifficulty,
  printBoardSolution,
  solveBoardLayout,
  solveCurrentPuzzle,
} from '../features/debug/chess-solver-rules.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    world: {
      getRoomMap: () => runtime.state.world.房间地图,
      getRooms: () => runtime.state.world.房间列表,
      getDungeon: () => runtime.state.world.地牢,
    },
    data: { getItemCellType: () => runtime.data.单元格类型.物品 },
    types: {
      getChessPiece: () => runtime.types.棋子,
      getRook: () => runtime.types.国际象棋车,
      getCannon: () => runtime.types.中国象棋炮,
      getBishop: () => runtime.types.国际象棋象,
      getKnight: () => runtime.types.国际象棋马,
    },
    platform: {
      getNow() {
        const performance = runtime.platform?.performance;
        return () => (performance?.now ? performance.now() : (runtime.platform?.window?.Date ?? Date).now());
      },
    },
    console: runtime.platform.console,
    rules: {
      getCurrentRoom: () => runtime.rules.puzzleDebug.获取当前玩家棋盘房间,
      getRoomPieces: () => runtime.rules.puzzleDebug.收集房间内棋子,
      getInventoryPieces: () => runtime.rules.puzzleDebug.收集背包棋子类,
      getSolveBoard: () => runtime.rules.puzzleDebug._求解棋盘布局,
      getCenterSequence: () => runtime.rules.puzzleDebug._生成中心优先单元序列,
      getPieceDifficulty: () => runtime.rules.puzzleDebug._棋子难度值,
      getPrintBoard: () => runtime.rules.puzzleDebug._打印棋盘方案到控制台,
      getCanPlace: () => runtime.rules.chess.可以放置,
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function requireLocalActor(runtime, actor) {
  const localActor = getLocalActor(runtime);
  if (actor !== localActor) throw new TypeError('Chess solver requires this runtime local actor');
  return localActor;
}

export function solveLocalChessPuzzle(runtime, options) {
  const actor = getLocalActor(runtime);
  return solveCurrentPuzzle(actor, getPorts(runtime), options);
}

export function getLocalChessRoom(runtime) {
  const actor = getLocalActor(runtime);
  return getCurrentPuzzleRoom(actor, getPorts(runtime));
}

export function collectLocalChessRoomPieces(runtime, room) {
  return collectRoomPieces(getPorts(runtime), room);
}

export function collectLocalChessInventoryPieces(runtime, max) {
  const actor = getLocalActor(runtime);
  return collectInventoryPieceClasses(actor, getPorts(runtime), max);
}

export function solveChessBoardForRuntime(runtime, width, height, pieceClasses, timeout) {
  return solveBoardLayout(getPorts(runtime), width, height, pieceClasses, timeout);
}

export function generateChessCenterSequence(width, height) {
  return generateCenterFirstCellSequence(width, height);
}

export function getChessPieceDifficulty(runtime, value) {
  return pieceDifficulty(getPorts(runtime), value);
}

export function printChessBoardSolution(runtime, room, solution) {
  return printBoardSolution(getPorts(runtime), room, solution);
}

/** Install the legacy console helper on this runtime's live window. */
export function installChessDebugGlobal(runtime) {
  const ans = (options = {}) => {
    try {
      return runtime.rules.puzzleDebug.调试_输出当前谜题答案.call(void 0, options);
    } catch (error) {
      Reflect.apply(runtime.platform.console.error, runtime.platform.console, ['ans() 执行出错：', error]);
      return null;
    }
  };
  if (typeof runtime.platform.window !== 'undefined') runtime.platform.window.ans = ans;
}

export function solveChessPuzzleForActor(runtime, actor, options) {
  requireLocalActor(runtime, actor);
  return solveCurrentPuzzle(actor, getPorts(runtime), options);
}
