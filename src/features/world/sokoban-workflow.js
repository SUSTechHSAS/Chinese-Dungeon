export async function generateSokobanPuzzle(ports, room, editorMode = false) {
  if (!room) return;
  const nativeGeneration = ports.nativeGeneration;
  Reflect.apply(ports.placement.clearRoom, undefined, [room]);
  room.类型 = '隐藏推箱子房间';
  room.解谜已完成 = false;
  const width = room.w;
  const height = room.h;
  if (width < 5 || height < 5 || editorMode || ports.game.isSifting) {
    Reflect.apply(ports.generation.generateJarRoomContents, undefined, [room]);
    return;
  }
  Reflect.apply(ports.notifications.addLog, undefined, ['正在构建一个古老的谜题...', '信息']);
  const generator = Reflect.construct(ports.constructors.levelGenerator, [
    width,
    height,
    // v1535 passed maxSolverIterations/maxNodesInMemory, which the generator
    // never reads, so every attempt ran the 5000/15000 defaults.
    {
      最大求解器迭代次数: 200,
      最大内存节点数: 20000,
      ...(nativeGeneration ? { nativeGeneration } : {}),
    },
  ]);
  try {
    const result = await Reflect.apply(generator.生成关卡, generator, [150]);
    if (nativeGeneration && nativeGeneration.current() !== true)
      throw Object.assign(new Error('Native puzzle generation expired'), { code: 'WORLD_GENERATION_STALE' });
    if (result && result.成功 && result.关卡) {
      const levelData = result.关卡;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (levelData.board[y][x] === 'wall') {
            const cell = ports.world.dungeon[room.y + y]?.[room.x + x];
            if (cell) cell.背景类型 = ports.cellTypes.wall;
          }
        }
      }
      Reflect.apply(ports.rooms.generateWalls, undefined, []);
      for (const pos of levelData.targets) {
        Reflect.apply(ports.placement.placeItemInCell, undefined, [
          Reflect.construct(ports.constructors.boxGoal, []),
          room.x + pos.x,
          room.y + pos.y,
        ]);
      }
      for (const pos of levelData.boxes) {
        Reflect.apply(ports.placement.placeItemInCell, undefined, [
          Reflect.construct(ports.constructors.box, []),
          room.x + pos.x,
          room.y + pos.y,
        ]);
      }
      Reflect.apply(ports.notifications.addLog, undefined, ['古老的谜题形成了！', '成功']);
    } else {
      // A bounded native search can legitimately fail. Use the single fallback
      // in catch so a partially failed fallback cannot be invoked twice.
      throw new Error('生成器未能产出有效关卡。');
    }
  } catch (error) {
    if (nativeGeneration && (error?.code === 'WORLD_GENERATION_STALE' || nativeGeneration.current() !== true))
      throw error;
    Reflect.apply(ports.console.error, undefined, ['生成推箱子谜题时发生错误:', error]);
    Reflect.apply(ports.notifications.show, undefined, ['谜题构建失败，空间似乎不稳定。', '错误', true]);
    Reflect.apply(ports.generation.generateJarRoomContents, undefined, [room]);
  }
}

export function checkSokobanPuzzleComplete(ports, roomId) {
  const room = ports.world.roomList.find((candidate) => candidate && candidate.id === roomId);
  if (!room || room.类型 !== '隐藏推箱子房间' || room.解谜已完成) return;
  const goals = [];
  const boxes = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const cell = ports.world.dungeon[y]?.[x];
      if (cell?.关联物品) {
        if (cell.关联物品 instanceof ports.constructors.boxGoal) goals.push(cell.关联物品);
        if (cell.关联物品 instanceof ports.constructors.box) boxes.push(cell.关联物品);
      }
    }
  }
  let allCovered = true;
  for (const goal of goals) {
    const cell = ports.world.dungeon[goal.y]?.[goal.x];
    const covered = boxes.some((box) => box.x === goal.x && box.y === goal.y);
    if (!covered) {
      allCovered = false;
      break;
    }
  }
  if (allCovered) Reflect.apply(ports.sokoban.resolveSuccess, undefined, [room]);
}

export function resolveSokobanPuzzle(ports, room) {
  room.解谜已完成 = true;
  Reflect.apply(ports.notifications.show, undefined, ['谜题解开了！一个隐藏的宝藏出现了！', '成功', true]);
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const cell = ports.world.dungeon[y]?.[x];
      if (
        cell?.关联物品 &&
        (cell.关联物品 instanceof ports.constructors.box ||
          cell.关联物品 instanceof ports.constructors.boxGoal)
      ) {
        cell.关联物品 = null;
        cell.类型 = null;
      }
    }
  }
  if (room.自定义奖励 && room.自定义奖励.length > 0) {
    room.自定义奖励.forEach((rewardConfig) => {
      const Reward = ports.registry.constructors[rewardConfig.类名];
      if (Reward) {
        Reflect.apply(ports.placement.placeItemInRoom, undefined, [
          Reflect.construct(Reward, [rewardConfig.配置 || {}]),
          room,
          ports.cellTypes.item,
          false,
          true,
        ]);
      }
    });
  } else Reflect.apply(ports.rooms.generateRewards, undefined, [room]);
  Reflect.apply(ports.renderer.draw, undefined, []);
}
