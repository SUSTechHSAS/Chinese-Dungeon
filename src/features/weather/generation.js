import { shuffleInPlace } from '../../core/shuffle.js';
/** Generate and refresh weather effects against an explicit world port. */
export function generateWeatherEffects(ports) {
  ports.world.setCurrentWeather([]);
  const weatherSetting = ports.game.getWeatherSetting();
  if (weatherSetting === '关闭') return;

  const shuffledWeather = shuffleInPlace([...ports.data.getAllWeather()], () => ports.random());
  const selectedCount = ports.random() < 0.5 ? 1 : Math.min(2, shuffledWeather.length);
  ports.world.setCurrentWeather(shuffledWeather.slice(0, selectedCount));

  if (ports.world.getCurrentWeather().includes('深夜')) {
    ports.notifications.getShow().call(void 0, '夜幕降临，周围变得一片漆黑...', '警告');
  }
  if (ports.world.getCurrentWeather().includes('雷暴')) {
    ports.notifications.getShow().call(void 0, '乌云密布，雷声滚滚...', '警告');
  }
  if (ports.world.getCurrentWeather().includes('大风')) {
    ports.notifications.getShow().call(void 0, '狂风呼啸，站稳脚跟！', '警告');
  }
  if (ports.world.getCurrentWeather().includes('严寒')) {
    ports.notifications.getShow().call(void 0, '严冬将至...', '警告');
    if (ports.world.getCurrentWeather().includes('严寒')) {
      ports.notifications.getShow().call(void 0, '严冬将至...', '警告');
      for (let y = 0; y < ports.world.getDungeonSize(); y++) {
        for (let x = 0; x < ports.world.getDungeonSize(); x++) {
          const cell = ports.world.getDungeon()[y]?.[x];
          if (cell && cell.环境 === ports.data.getEnvironmentTypes().水) {
            cell.环境 = ports.data.getEnvironmentTypes().冰;
          }
        }
      }
    }
  }
  if (ports.world.getCurrentWeather().includes('诡魅')) {
    ports.notifications.getShow().call(void 0, '空气中弥漫着诡异的气息，你的感知似乎受到了干扰...', '警告');
  }
}

export function refreshEerieRooms(ports, oldPlayerX, oldPlayerY, playerX, playerY) {
  const oldVisibleRooms = ports.rules.getVisibleRooms().call(void 0, oldPlayerX, oldPlayerY);
  const newVisibleRooms = ports.rules.getVisibleRooms().call(void 0, playerX, playerY);
  ports.world.getRooms().forEach((room) => {
    if (
      room.类型?.slice(0, 2) === '隐藏' ||
      !ports.world.getVisitedRooms().has(room.id) ||
      newVisibleRooms.has(room.id) ||
      room.id === 0 ||
      ports.isRoomProtected?.(room) === true
    ) {
      return;
    }
    if (oldVisibleRooms.has(room.id)) {
      ports.rules.getRefreshRoomContent().call(void 0, room);
    }
  });
}

export function getVisibleRoomIds(ports, centerX, centerY) {
  const visionRange = ports.rules.getVisionRange().call(void 0) + 2;
  const roomIds = new Set();
  for (let dy = -visionRange; dy <= visionRange; dy++) {
    for (let dx = -visionRange; dx <= visionRange; dx++) {
      const checkX = centerX + dx;
      const checkY = centerY + dy;
      if (
        checkX >= 0 &&
        checkX < ports.world.getDungeonSize() &&
        checkY >= 0 &&
        checkY < ports.world.getDungeonSize()
      ) {
        const distance = Math.abs(dx) + Math.abs(dy);
        if (distance <= visionRange) {
          const roomId = ports.world.getRoomMap()[checkY][checkX];
          if (roomId !== -1) roomIds.add(roomId);
        }
      }
    }
  }
  return roomIds;
}
