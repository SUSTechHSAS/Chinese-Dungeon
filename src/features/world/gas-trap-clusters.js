export function revealGasTrapCluster(ports, trapId, poisonDuration, poisonStrength) {
  const pendingTraps = [];
  for (let y = 0; y < ports.world.getDungeonSize(); y++) {
    for (let x = 0; x < ports.world.getDungeonSize(); x++) {
      const item = ports.world.getItemAt(x, y);
      if (ports.types.isInvisibleGasTrap(item) && item.自定义数据.get('关联陷阱ID') === trapId) {
        pendingTraps.push({ x, y, item });
      }
    }
  }

  if (pendingTraps.length > 0) {
    ports.rules.getNotification().call(void 0, `陷阱被激活了，周围的毒气喷涌而出！`, '警告', true);
  }

  pendingTraps.forEach((entry) => {
    const { x, y, item } = entry;
    if (ports.world.getItemAt(x, y) === item) {
      const Gas = ports.types.getGasType();
      const gas = new Gas({
        中毒持续: poisonDuration,
        中毒强度: poisonStrength,
        来源: '陷阱',

        倒计时: 9999,
        爆炸时间: 9999,
      });
      ports.world.clearItemAndType(x, y);
      if (ports.rules.getPlaceItem().call(void 0, gas, x, y)) ports.world.addTimer(gas);
    }
  });
  ports.rules.getRenderer().call(void 0);
}

export function generateGasTrapCluster(ports, room) {
  if (room.id === 0 || room.类型 !== '房间') return;

  const mode = ports.random.getRandom().call(void 0) < 0.5 ? '十字' : 'X形';
  let length = 2 + Math.floor(ports.random.getRandom().call(void 0) * 2);

  for (let attempt = 0; attempt < 100; attempt++) {
    const centerX = room.x + 1 + Math.floor(ports.random.getRandom().call(void 0) * (room.w - 2));
    const centerY = room.y + 1 + Math.floor(ports.random.getRandom().call(void 0) * (room.h - 2));

    const coordinates = [];
    if (ports.rules.getPositionAvailability().call(void 0, centerX, centerY, false)) {
      coordinates.push({ x: centerX, y: centerY });
    } else {
      continue;
    }

    const directions =
      mode === '十字'
        ? [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]
        : [
            [1, 1],
            [-1, -1],
            [1, -1],
            [-1, 1],
          ];

    let pathFailed = false;
    for (const [dx, dy] of directions) {
      let previousX = centerX;
      let previousY = centerY;
      for (let index = 1; index <= length; index++) {
        const currentX = centerX + index * dx;
        const currentY = centerY + index * dy;

        if (
          ports.rules
            .getMovementFeasibility()
            .call(void 0, previousX, previousY, currentX, currentY, false) &&
          ports.rules.getPositionAvailability().call(void 0, currentX, currentY, false) &&
          ((ports.world.getBackgroundTypeAt(currentY, currentX) == ports.types.getRoomCellType() &&
            ports.world.getDungeonGenerationMode() == 'default') ||
            ports.world.getDungeonGenerationMode() == 'cave')
        ) {
          coordinates.push({ x: currentX, y: currentY });
          previousX = currentX;
          previousY = currentY;
        } else {
          pathFailed = true;
          break;
        }
      }
    }
    if (pathFailed) {
      pathFailed = false;
      continue;
    }

    const uniqueCoordinates = [...new Map(coordinates.map((item) => [`${item.x},${item.y}`, item])).values()];
    const allAvailable = uniqueCoordinates.every((position) =>
      ports.rules.getPositionAvailability().call(void 0, position.x, position.y, false),
    );

    if (allAvailable && uniqueCoordinates.length > 2) {
      const trapId = ports.rules.getTimeRandomNumber().call(void 0, 15);
      const strengthened =
        ports.random.getRandom().call(void 0) < 0.15 + ports.world.getCurrentFloor() * 0.02;

      uniqueCoordinates.forEach((position) => {
        const InvisibleGasTrap = ports.types.getInvisibleGasTrapType();
        const trap = new InvisibleGasTrap({ 强化: strengthened, 关联陷阱ID: trapId });
        ports.rules.getPlaceItem().call(void 0, trap, position.x, position.y);
      });
      break;
    }
    if (attempt % 50 === 0) length = 2 + Math.floor(ports.random.getRandom().call(void 0) * 2);
  }
}
