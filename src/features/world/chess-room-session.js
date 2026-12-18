export function refreshEerieRoomContents(actor, ports, room) {
  ports.rules.getAddLog().call(void 0, `房间 ${room.id} 的气息变得混乱不清...`, '警告');
  ports.world.getVisitedRooms().delete(room.id);

  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const cell = ports.world.getDungeon()[y]?.[x];
      if (!cell) continue;

      if (cell.关联物品) {
        const item = cell.关联物品;
        if (item instanceof ports.types.getKey() || item.类型 === '楼梯') continue;

        const assignmentWorld = ports.assignment.world;
        assignmentWorld.所有计时器 = assignmentWorld.所有计时器.filter(
          (timer) => timer.唯一标识 !== item.唯一标识,
        );

        if (actor.inventory.has(item.唯一标识)) {
          ports.rules.getDestroyItem().call(void 0, item.唯一标识, true);
        } else {
        }
        cell.关联物品 = null;
        cell.类型 = null;
        cell.颜色索引 = ports.data.getColors().length;
      }

      if (cell.关联怪物) {
        const monster = cell.关联怪物;
        const assignmentWorld = ports.assignment.world;
        assignmentWorld.所有怪物 = assignmentWorld.所有怪物.filter((entry) => entry !== monster);
        ports.world.getMonsterStatuses().delete(monster);
        monster.血条元素?.remove();
        cell.关联怪物 = null;
      }
    }
  }

  const gameMode = ports.game.getMode();
  const monsterLevel =
    gameMode === '地图编辑器' || gameMode === '编辑器游玩' || ports.game.getIsCustomLevel()
      ? (ports.game.getCustomSettings().诡魅天气怪物层级 ?? 1)
      : ports.world.getCurrentFloor();

  const monsterCount = Math.floor(ports.game.getRandom() * 3) + 1;
  const eerieMonsterPool = [];
  for (let level = 0; level <= monsterLevel; level++) {
    const plan = ports.world.getMonsterPlan();
    if (plan.has(level)) {
      plan.get(level).forEach((definition) => {
        if (!eerieMonsterPool.some((entry) => entry.类.name === definition.类.name)) {
          eerieMonsterPool.push(definition);
        }
      });
    }
  }
  const candidates = eerieMonsterPool.filter((entry) => entry.类.name !== '大魔法师');

  if (candidates.length > 0) {
    for (let index = 0; index < monsterCount; index++) {
      const totalWeight = candidates.reduce((sum, entry) => sum + entry.权重, 0);
      let randomValue = ports.game.getRandom() * totalWeight;
      let selected = candidates[0];
      for (const entry of candidates) {
        if (randomValue <= entry.权重) {
          selected = entry;
          break;
        }
        randomValue -= entry.权重;
      }

      let placed = false;
      for (let attempt = 0; attempt < 10; attempt++) {
        const x = room.x + Math.floor(ports.game.getRandom() * room.w);
        const y = room.y + Math.floor(ports.game.getRandom() * room.h);
        if (ports.rules.getPositionAvailable().call(void 0, x, y, false)) {
          const monster = new selected.类({
            x,
            y,
            房间ID: room.id,
            强化: ports.game.getRandom() < 0.1,
          });
          ports.rules.getPlaceMonster().call(void 0, monster, x, y);
          placed = true;
          break;
        }
      }
    }
  }

  if (ports.game.getRandom() < 0.5) {
    const quantity = Math.floor(ports.game.getRandom() * (5 + ports.world.getCurrentFloor())) + 1;
    ports.rules.getPlaceItem().call(void 0, new (ports.types.getGold())({ 数量: quantity }), room);
  } else if (ports.game.getRandom() < 0.3) {
    ports.rules.getGenerateItems().call(void 0, [room]);
  }
}

export function checkChessPuzzleSuccess(actor, ports, requiredPieceCount) {
  const roomId = ports.world.getRoomMap()[actor.position.y][actor.position.x];
  if (roomId === -1) return false;

  const room = ports.world.getRooms()[roomId];
  if (room.类型 !== '隐藏解谜棋盘') return false;
  let pieceCount = 0;
  const width = room.w;
  const height = room.h;
  const board = Array(height)
    .fill(null)
    .map(() => Array(width).fill(0));
  const pieces = [];

  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      if (
        ports.world.getDungeon()[y][x].类型 === ports.data.getCellTypes().物品 &&
        ports.world.getDungeon()[y][x].关联物品 instanceof ports.types.getChessPiece() &&
        ports.world.getDungeon()[y][x].关联物品.堆叠数量 === 1
      ) {
        board[y - room.y][x - room.x] = ports.world.getDungeon()[y][x].关联物品;
        pieces.push({
          x: x - room.x,
          y: y - room.y,
          棋子: ports.world.getDungeon()[y][x].关联物品,
        });
        pieceCount++;
      }
    }
  }

  if (pieceCount >= requiredPieceCount) {
    for (const pieceInfo of pieces) {
      const attacks = pieceInfo.棋子.可攻击位置(pieceInfo.x, pieceInfo.y, board);
      for (const other of pieces) {
        if (pieceInfo === other) continue;
        if (attacks.some((position) => position.x === other.x && position.y === other.y)) return false;
      }
    }

    ports.rules.getResolvePuzzleSuccess().call(void 0, room);
    return true;
  }
  return false;
}
