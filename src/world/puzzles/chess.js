import {
  canPlaceChessPieceWithRuntime,
  generateChessPuzzleWithRuntime,
  scoreChessPieceThreatWithRuntime,
} from '../../application/chess-puzzle-generation.js';
import { bindChessRoomSession } from '../../application/chess-room-session.js';
/**
 * world/puzzles/chess
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/puzzles/chess';

const sessions = new WeakMap();

function getChessRoomSession(runtime) {
  if (!sessions.has(runtime)) sessions.set(runtime, bindChessRoomSession(runtime));
  return sessions.get(runtime);
}

export function install($game) {
  // Original statement 764, HTML line 50623
  $game.defineFunction('刷新房间内容', function 刷新房间内容(房间) {
    return getChessRoomSession($game).refreshFromLegacy(房间);
  });

  // Original statement 765, HTML line 50729
  $game.defineFunction('检查解谜是否成功', function 检查解谜是否成功(棋子数量) {
    return getChessRoomSession($game).checkSuccessFromLegacy(棋子数量);
  });

  // Original statement 766, HTML line 50788
  $game.defineFunction('生成解谜棋盘', function 生成解谜棋盘(房间) {
    return generateChessPuzzleWithRuntime($game, 房间);
  });

  // Original statement 767, HTML line 50950
  $game.defineFunction('可以放置', function 可以放置(x, y, 棋子类, 棋盘) {
    return canPlaceChessPieceWithRuntime($game, x, y, 棋子类, 棋盘);
  });

  // Original statement 768, HTML line 50997
  $game.defineFunction('计算新增威胁格子数', function 计算新增威胁格子数(x, y, 棋子类, 棋盘) {
    return scoreChessPieceThreatWithRuntime($game, x, y, 棋子类, 棋盘);
  });
}
