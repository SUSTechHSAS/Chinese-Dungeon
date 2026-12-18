export function placeMazeRoomGroups(ports, actor, startRegion, editorMode = false) {
  let currentRegion = startRegion;
  ports.game.sokobanTasks = [];
  for (let i = 0; i < 200 + ports.world.currentFloor * 15; i++) {
    const width = (Math.floor(ports.game.prng.call(void 0) * 4) + 2) * 2 + 1;
    const height = (Math.floor(ports.game.prng.call(void 0) * 4) + 2) * 2 + 1;
    const x = Math.floor(ports.game.prng.call(void 0) * ((ports.world.dungeonSize - width) / 2)) * 2 + 1;
    const y = Math.floor(ports.game.prng.call(void 0) * ((ports.world.dungeonSize - height) / 2)) * 2 + 1;

    if (ports.rooms.isRegionAvailable.call(void 0, x, y, width, height, 2)) {
      let roomType = '房间';
      if (ports.world.roomList.length > 2 && ports.game.prng.call(void 0) < 0.12) {
        roomType = '挑战房间';
      } else if (ports.world.roomList.length > 2 && ports.game.prng.call(void 0) < 0.1) {
        roomType = '单向房间';
      } else if (ports.world.roomList.length > 2 && ports.game.prng.call(void 0) < 0.15) {
        roomType = '黑暗房间';
      }

      const newRoom = {
        x,
        y,
        w: width,
        h: height,
        id: currentRegion,
        名称: `房间_${currentRegion}`,
        门: [],
        类型: roomType,
        已连接: true,
      };

      if (roomType === '挑战房间') {
        newRoom.挑战状态 = {
          进行中: false,
          已完成: false,
          当前波次: 0,
          总波次:
            4 +
            Math.round(ports.game.prng.call(void 0) * Math.floor(ports.world.currentFloor / 2)) +
            (actor.attributes.挑战波数增加 || 0),
          波次最大回合数: 30 + ports.world.currentFloor * 3,
          波次当前回合数: 0,
          波次内怪物: [],
          原始门数据: [],
          挑战怪物层级: ports.world.currentFloor,
        };
      }
      ports.world.roomList.push(newRoom);
      ports.world.roomList.sort((a, b) => a.id - b.id);
      for (let roomY = y; roomY < y + height; roomY++) {
        for (let roomX = x; roomX < x + width; roomX++) {
          ports.world.dungeon[roomY][roomX].背景类型 = ports.cellTypes.room;
          ports.world.roomMap[roomY][roomX] = currentRegion;
        }
      }
      if (roomType === '房间' && ports.world.roomList.length > 3 && ports.game.prng.call(void 0) < 0.17) {
        const roomThemes = [
          { 类型: '隐藏解谜棋盘', 概率: 0.15 },
          { 类型: '隐藏罐子房间', 概率: 0.25 },
          { 类型: '隐藏植物房间', 概率: 0.2 },
          { 类型: '隐藏书库房间', 概率: 0.25 },
          { 类型: '隐藏药水房间', 概率: 0.15 },
          { 类型: '隐藏推箱子房间', 概率: 0.2 },
        ];
        const selectedTheme = ports.spawning.chooseWeighted.call(
          void 0,
          roomThemes.map((theme) => ({ 值: theme.类型, 权重: theme.概率 })),
        );
        newRoom.类型 = selectedTheme;

        if (selectedTheme === '隐藏推箱子房间') {
          ports.game.sokobanTasks.push(ports.sokoban.generate.call(void 0, newRoom, editorMode));
        } else {
          switch (selectedTheme) {
            case '隐藏解谜棋盘':
              ports.chess.generateBoard.call(void 0, newRoom);
              break;
            case '隐藏罐子房间':
              ports.generation.generateJarRoomContents.call(void 0, newRoom);
              break;
            case '隐藏植物房间':
              ports.generation.generatePlantRoomContents.call(void 0, newRoom);
              break;
            case '隐藏书库房间':
              ports.generation.generateLibraryRoomContents.call(void 0, newRoom);
              break;
            case '隐藏药水房间':
              ports.generation.generatePotionRoomContents.call(void 0, newRoom);
              break;
          }
        }
      }

      currentRegion++;
    }
    if (currentRegion > ports.world.maxRooms) break;
  }
  return currentRegion;
}
