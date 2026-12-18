import {
  collectLocalChessInventoryPieces,
  collectLocalChessRoomPieces,
  generateChessCenterSequence,
  getChessPieceDifficulty,
  getLocalChessRoom,
  installChessDebugGlobal,
  printChessBoardSolution,
  solveChessBoardForRuntime,
  solveLocalChessPuzzle,
} from '../../application/chess-solver.js';

/** Legacy puzzle-debug bindings; rule ownership lives in feature/application ports. */
export const id = 'features/debug/chess-solver';

export function install($game) {
  $game.addInitializer(1057, function () {
    installChessDebugGlobal($game);
  });

  $game.defineFunction('调试_输出当前谜题答案', function 调试_输出当前谜题答案(选项 = {}) {
    return solveLocalChessPuzzle($game, 选项);
  });
  $game.defineFunction('获取当前玩家棋盘房间', function 获取当前玩家棋盘房间() {
    return getLocalChessRoom($game);
  });
  $game.defineFunction('收集房间内棋子', function 收集房间内棋子(房间) {
    return collectLocalChessRoomPieces($game, 房间);
  });
  $game.defineFunction('收集背包棋子类', function 收集背包棋子类(最多数量 = Infinity) {
    return collectLocalChessInventoryPieces($game, 最多数量);
  });
  $game.defineFunction('_求解棋盘布局', function _求解棋盘布局(宽, 高, 棋子类数组, 超时毫秒 = 10000) {
    return solveChessBoardForRuntime($game, 宽, 高, 棋子类数组, 超时毫秒);
  });
  $game.defineFunction('_生成中心优先单元序列', function _生成中心优先单元序列(宽, 高) {
    return generateChessCenterSequence(宽, 高);
  });
  $game.defineFunction('_棋子难度值', function _棋子难度值(实例或类) {
    return getChessPieceDifficulty($game, 实例或类);
  });
  $game.defineFunction('_打印棋盘方案到控制台', function _打印棋盘方案到控制台(房间, 解) {
    return printChessBoardSolution($game, 房间, 解);
  });
}
