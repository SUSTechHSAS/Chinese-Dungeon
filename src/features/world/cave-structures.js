export function generateCaveBarricades(ports) {
  const count = Math.ceil(ports.world.roomList.length / 4 + ports.world.currentFloor / 2);
  for (let i = 0; i < count; i++) {
    let placed = false;
    let attempts = 0;
    while (!placed && attempts < 50) {
      attempts++;
      const x = Math.floor(ports.random() * (ports.world.dungeonSize - 2)) + 1;
      const y = Math.floor(ports.random() * (ports.world.dungeonSize - 2)) + 1;
      if (!ports.effects.positionAvailable().call(void 0, x, y, false)) continue;
      const randomValue = ports.random();
      let FenceClass;
      if (randomValue < 0.5) FenceClass = ports.types.木栅栏;
      // v1535 tested < 0.5 twice, so stone fences could never be generated.
      else if (randomValue < 0.8) FenceClass = ports.types.石栅栏;
      else FenceClass = ports.types.铁栅栏;

      if (ports.world.generationMode === 'cave') {
        const length =
          5 + Math.floor(ports.random() * ports.world.currentFloor) + Math.ceil(ports.world.currentFloor / 2);
        const horizontal = ports.random() < 0.5;
        const dx = horizontal ? 1 : 0;
        const dy = horizontal ? 0 : 1;
        for (let k = 0; k < length; k++) {
          const tx = x + k * dx;
          const ty = y + k * dy;
          if (ports.effects.positionAvailable().call(void 0, tx, ty, false)) {
            ports.effects.placeItem().call(void 0, new FenceClass({}), tx, ty);
            placed = true;
          }
        }
      } else {
        const checkDirection = (dx, dy) => {
          let tx = x;
          let ty = y;
          while (
            ports.effects.positionAvailable().call(void 0, tx, ty, false) &&
            ports.effects.quickAdjacentMove().call(void 0, tx - dx, ty - dy, tx, ty)
          ) {
            tx += dx;
            ty += dy;
          }
          if (ports.world.dungeon[ty]?.[tx]?.背景类型 !== ports.data.cellTypes.wall) return false;
          let bx = x - dx;
          let by = y - dy;
          while (
            ports.effects.positionAvailable().call(void 0, bx, by, false) &&
            ports.effects.quickAdjacentMove().call(void 0, bx + dx, by + dy, bx, by)
          ) {
            bx -= dx;
            by -= dy;
          }
          if (ports.world.dungeon[by]?.[bx]?.背景类型 !== ports.data.cellTypes.wall) return false;
          return true;
        };
        const horizontalBlocked = checkDirection(1, 0);
        const verticalBlocked = checkDirection(0, 1);
        let dx = 0;
        let dy = 0;
        if (horizontalBlocked && verticalBlocked) {
          if (ports.random() < 0.5) dx = 1;
          else dy = 1;
        } else if (horizontalBlocked) {
          dx = 1;
        } else if (verticalBlocked) {
          dy = 1;
        } else {
          continue;
        }
        let tx = x;
        let ty = y;
        while (ports.effects.positionAvailable().call(void 0, tx, ty, false)) {
          ports.effects.placeItem().call(void 0, new FenceClass({}), tx, ty);
          tx += dx;
          ty += dy;
          placed = true;
        }
        tx = x - dx;
        ty = y - dy;
        while (ports.effects.positionAvailable().call(void 0, tx, ty, false)) {
          ports.effects.placeItem().call(void 0, new FenceClass({}), tx, ty);
          tx -= dx;
          ty -= dy;
          placed = true;
        }
      }
    }
  }
}

export function createCaveStair(ports, type) {
  const isDown = type === '下楼';
  return {
    类型: '楼梯',
    图标: isDown ? ports.render.stairs.down : ports.render.stairs.up,
    显示图标: isDown ? ports.render.stairs.down : ports.render.stairs.up,
    颜色索引: ports.data.colors.length,
    使用: () => {
      ports.effects
        .switchFloor()
        .call(void 0, ports.world.currentFloor + (isDown ? 1 : -1), false, null, true);
    },
    唯一标识: Symbol.for('楼梯_' + type),
    获取名称: () => (isDown ? '下楼楼梯' : '上楼楼梯'),
    自定义数据: new Map(),
    品质: 1,
    能否拾起: false,
    是否正常物品: false,
    是否隐藏: false,
    是否为隐藏物品: false,
    效果描述: null,
    已装备: false,
    装备槽位: null,
    堆叠数量: 1,
    最大堆叠数量: 1,
    颜色表: ports.data.colors,
  };
}
