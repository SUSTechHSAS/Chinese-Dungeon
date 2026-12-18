export function generateChessPuzzle(ports, room) {
  const width = room.w;
  const height = room.h;
  const area = width * height;

  const random = () =>
    typeof ports.game.prng === 'function' ? ports.game.prng.call(void 0) : ports.game.prng.call(void 0);
  // The search budget is counted in search steps, not milliseconds. v1535 stopped on the clock,
  // so the same seed built a different board (and drew a different amount of prng) on a faster or
  // busier machine; a shared or daily seed did not reproduce its chess rooms (bugfix audit
  // chess-puzzle-determinism). STEPS_PER_MS keeps roughly the old search size on a typical laptop.
  const STEPS_PER_MS = 120;
  let steps = 0;
  const now = () => steps / STEPS_PER_MS;

  const totalTimeLimit = Math.min(1000, 35 + Math.floor(area * 0.35));
  const restartCount = Math.min(6, Math.max(2, Math.ceil(Math.log2(area + 3))));
  const pieceTypes = [ports.types.rook, ports.types.bishop, ports.types.cannon, ports.types.knight];

  let globalBestBoard = null;
  let globalBestCount = 0;

  const globalStart = now();
  let remainingBudget = totalTimeLimit;

  for (let restart = 0; restart < restartCount && remainingBudget > 0; restart++) {
    const singleRunLimit = Math.max(10, Math.floor(remainingBudget / (restartCount - restart)));

    const weights = {
      w吃: 2.8 + random() * 1.0,
      w空: 1.8 + random() * 0.8,
      w线: 0.8 + random() * 0.8,
      噪声: 0.12 + random() * 0.25,
    };
    const centerExponent = 0.9 + random() * 0.8;
    const orderNoise = 0.15 + random() * 0.25;
    const initialTemperature = 1.0 + random() * 0.6;
    const minTemperature = 0.35 + random() * 0.15;
    const beamWidthLimit = area >= 120 ? 4 : area >= 64 ? 3 : 2;
    const skipProbability = 0.05 + 0.1 * random();

    const board = Array.from({ length: height }, () => Array(width).fill(0));
    Object.defineProperty(board, '__权重', {
      value: weights,
      enumerable: false,
      configurable: true,
      writable: false,
    });

    const cells = [];
    const centerX = (width - 1) / 2;
    const centerY = (height - 1) / 2;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dx = x - centerX;
        const dy = y - centerY;
        const distanceSquared = dx * dx + dy * dy;
        const key = -Math.pow(distanceSquared + 1e-6, centerExponent) + (random() - 0.5) * orderNoise;
        cells.push({ x, y, key });
      }
    }
    cells.sort((a, b) => b.key - a.key);

    let placedCount = 0;
    let localBestBoard = null;
    let localBestCount = 0;
    const runStart = now();

    const updateLocalBest = () => {
      if (placedCount > localBestCount) {
        localBestCount = placedCount;
        localBestBoard = board.map((row) => row.slice());
      }
    };

    const timedOut = () => now() - runStart > singleRunLimit;
    const temperatureAt = (index) => {
      const progress = index / cells.length;
      return minTemperature + (initialTemperature - minTemperature) * (1 - progress);
    };

    function search(index) {
      steps++;
      if (timedOut()) {
        updateLocalBest();
        return true;
      }
      if (index >= cells.length) {
        updateLocalBest();
        return false;
      }

      const remaining = cells.length - index;
      if (placedCount + remaining <= localBestCount) return false;

      const { x, y } = cells[index];
      if (board[y][x]) return search(index + 1);

      const temperature = temperatureAt(index);
      const normalizedTemperature =
        (temperature - minTemperature) / Math.max(1e-6, initialTemperature - minTemperature);
      if (random() < skipProbability * (0.5 + 0.5 * normalizedTemperature)) {
        if (search(index + 1)) return true;
      }

      const candidates = [];
      for (const PieceType of pieceTypes) {
        if (ports.rules.chess.canPlace.call(void 0, x, y, PieceType, board)) {
          const score = ports.rules.chess.scoreThreat.call(void 0, x, y, PieceType, board);
          const key = score + (random() - 0.5) * 2 * weights.噪声 * temperature;
          candidates.push({ PieceType, score, key });
        }
      }

      if (candidates.length > 0) {
        candidates.sort((a, b) => b.key - a.key);
        let beamWidth = 1 + Math.floor(random() * beamWidthLimit);
        beamWidth = Math.min(beamWidth, candidates.length);

        for (let i = 0; i < beamWidth; i++) {
          const candidate = candidates[i];
          board[y][x] = new candidate.PieceType({});
          placedCount++;
          if (search(index + 1)) return true;
          placedCount--;
          board[y][x] = 0;
        }
      }

      return search(index + 1);
    }

    search(0);

    if (localBestCount > globalBestCount) {
      globalBestCount = localBestCount;
      globalBestBoard = localBestBoard;
    }

    remainingBudget = totalTimeLimit - (now() - globalStart);
  }

  const resultBoard = globalBestBoard || Array.from({ length: height }, () => Array(width).fill(0));
  const pieces = [];
  room.棋子数量 = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (resultBoard[y][x]) pieces.push(resultBoard[y][x]);
    }
  }
  pieces.forEach((piece) => {
    ports.rules.placement.placeItemInRoom.call(void 0, piece, room);
    room.棋子数量++;
  });

  return { 棋盘: resultBoard };
}

export function canPlaceChessPiece(ports, x, y, PieceType, board) {
  const height = board.length;
  const width = board[0]?.length || 0;

  if (x < 0 || x >= width || y < 0 || y >= height) return false;
  if (board[y][x]) return false;

  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const existing = board[j][i];
      if (!existing) continue;
      const attacks = existing.可攻击位置(i, j, board);
      for (let k = 0; k < attacks.length; k++) {
        const position = attacks[k];
        if (position.x === x && position.y === y) return false;
      }
    }
  }

  const temporary = board.map((row) => row.slice());
  temporary[y][x] = new PieceType({});
  const newAttacks = temporary[y][x].可攻击位置(x, y, temporary);
  for (let k = 0; k < newAttacks.length; k++) {
    const position = newAttacks[k];
    if (temporary[position.y]?.[position.x]) return false;
  }

  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const existing = temporary[j][i];
      if (!existing) continue;
      if (existing instanceof ports.types.cannon) {
        const cannonAttacks = existing.可攻击位置(i, j, temporary);
        for (let k = 0; k < cannonAttacks.length; k++) {
          const position = cannonAttacks[k];
          if (temporary[position.y]?.[position.x]) return false;
        }
      }
    }
  }

  return true;
}

export function scoreChessPieceThreat(ports, x, y, PieceType, board) {
  const height = board.length;
  const width = board[0]?.length || 0;
  const weights = (board && board.__权重) || { w吃: 3, w空: 1, w线: 1, 噪声: 0 };

  const temporary = board.map((row) => row.slice());
  temporary[y][x] = new PieceType({});

  const attacks = temporary[y][x].可攻击位置(x, y, temporary);

  let emptyThreats = 0;
  let capturePotential = 0;
  for (let k = 0; k < attacks.length; k++) {
    const position = attacks[k];
    if (position.x < 0 || position.x >= width || position.y < 0 || position.y >= height) continue;
    if (temporary[position.y][position.x]) capturePotential++;
    else emptyThreats++;
  }

  let lineControl = 0;
  if (PieceType === ports.types.rook) {
    lineControl = width - 1 + (height - 1);
  } else if (PieceType === ports.types.bishop) {
    const directions = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];
    for (const [dx, dy] of directions) {
      for (let i = 1; ; i++) {
        const nextX = x + i * dx;
        const nextY = y + i * dy;
        if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) break;
        lineControl++;
      }
    }
  } else if (PieceType === ports.types.knight) {
    const dxs = [-2, -2, -1, -1, 1, 1, 2, 2];
    const dys = [-1, 1, -2, 2, -2, 2, -1, 1];
    for (let i = 0; i < 8; i++) {
      const nextX = x + dxs[i];
      const nextY = y + dys[i];
      if (nextX >= 0 && nextX < width && nextY >= 0 && nextY < height) lineControl++;
    }
  } else if (PieceType === ports.types.cannon) {
    const directions = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dy] of directions) {
      let empty = 0;
      let i = 1;
      for (; ; i++) {
        const nextX = x + i * dx;
        const nextY = y + i * dy;
        if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) break;
        if (temporary[nextY][nextX]) break;
        empty++;
      }
      lineControl += Math.floor(empty / 2);
    }
  }

  return weights.w吃 * capturePotential + weights.w空 * emptyThreats + weights.w线 * lineControl;
}
