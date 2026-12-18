import {
  canPlaceChessPiece,
  generateChessPuzzle,
  scoreChessPieceThreat,
} from '../features/world/chess-puzzle-generation.js';

const portsByRuntime = new WeakMap();

function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  }
  return selectors;
}

function createPorts(runtime) {
  return {
    game: liveSelectors(runtime, {
      prng: (current) => current.state.game.prng,
    }),
    platform: {
      get performance() {
        return runtime.platform.performance;
      },
      getNow() {
        const performance = runtime.platform?.performance;
        return () => (performance?.now ? performance.now() : (runtime.platform?.window?.Date ?? Date).now());
      },
    },
    types: liveSelectors(runtime, {
      rook: (current) => current.types.国际象棋车,
      bishop: (current) => current.types.国际象棋象,
      cannon: (current) => current.types.中国象棋炮,
      knight: (current) => current.types.国际象棋马,
    }),
    rules: {
      chess: liveSelectors(runtime, {
        canPlace: (current) => current.rules.chess.可以放置,
        scoreThreat: (current) => current.rules.chess.计算新增威胁格子数,
      }),
      placement: liveSelectors(runtime, {
        placeItemInRoom: (current) => current.rules.placement.放置物品到房间,
      }),
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function generateChessPuzzleWithRuntime(runtime, room) {
  return generateChessPuzzle(getPorts(runtime), room);
}

export function canPlaceChessPieceWithRuntime(runtime, x, y, PieceType, board) {
  return canPlaceChessPiece(getPorts(runtime), x, y, PieceType, board);
}

export function scoreChessPieceThreatWithRuntime(runtime, x, y, PieceType, board) {
  return scoreChessPieceThreat(getPorts(runtime), x, y, PieceType, board);
}
