export function inspectTeleportMenuAccess(ports) {
  if (!ports.game.developerMode) {
    if (ports.game.customTeleportDisabled) {
      ports.effects.notify.call(void 0, '此模式禁用了传送菜单。', '警告');
      return { allowed: false, result: undefined };
    }
    if (ports.game.globalTeleportDisabled) {
      ports.effects.notify.call(void 0, '此关卡禁用了传送菜单。', '警告');
      return { allowed: false, result: undefined };
    }
    if (ports.world.currentWeather.includes('诡魅')) {
      ports.effects.notify.call(void 0, '诡异的气息干扰了空间传送！', '错误');
      return { allowed: false, result: undefined };
    }
    if (ports.world.currentFloor % 5 === 0 && ports.world.currentFloor > 0) {
      ports.effects.notify.call(void 0, '当前地牢无法使用传送菜单', '错误');
      return { allowed: false, result: false };
    }
    if (ports.game.survivalChallenge) {
      ports.effects.notify.call(void 0, '强大的结界阻止了空间传送！', '错误');
      return { allowed: false, result: false };
    }
    if (ports.game.mode === '地图编辑器') {
      ports.effects.notify.call(void 0, '不支持在地图编辑器传送', '错误');
      return { allowed: false, result: undefined };
    }
    if (
      ports.game.mode === '地图编辑器' ||
      ports.game.mode === '死亡界面' ||
      ports.game.mode === '胜利' ||
      ports.game.mode === '图鉴选择' ||
      ports.game.mode === '图鉴'
    )
      return { allowed: false, result: undefined };
  }
  return { allowed: true, result: undefined };
}

/** Shared pre-prompt rules; a network menu can inspect without creating a local point or ID. */
export function inspectTeleportPointSave(actor, ports) {
  if (ports.world.teleportPoints.length >= ports.data.maxTeleportPoints) {
    ports.effects.notify.call(void 0, `最多只能保存 ${ports.data.maxTeleportPoints} 个传送点！`, '错误');
    return false;
  }
  if (ports.world.currentFloor === null) {
    ports.effects.notify.call(void 0, `不能在当前楼层设置传送点！`, '错误');
    return false;
  }
  if (ports.world.currentWeather.includes('诡魅') || ports.world.currentWeather.includes('深夜')) {
    ports.effects.notify.call(void 0, `奇怪的气氛阻止了传送点的保存...`, '错误');
    return false;
  }
  const currentLocationId = `${ports.world.currentFloor}-${actor.position.x}-${actor.position.y}`;
  if (
    ports.world.teleportPoints.some((point) => `${point.层数}-${point.x}-${point.y}` === currentLocationId)
  ) {
    ports.effects.notify.call(void 0, '当前位置已存在传送点！', '警告');
    return false;
  }

  return true;
}

export function saveTeleportPoint(actor, ports) {
  if (!inspectTeleportPointSave(actor, ports)) return;

  let pointName = ports.platform.prompt.call(
    void 0,
    `为传送点命名（可选，当前：第 ${ports.world.currentFloor} 层 (${actor.position.x}, ${actor.position.y})）：`,
    `第 ${ports.world.currentFloor} 层 (${actor.position.x}, ${actor.position.y})`,
  );
  if (pointName === null) return;
  if (pointName.trim() === '') {
    pointName = `第 ${ports.world.currentFloor} 层 (${actor.position.x}, ${actor.position.y})`;
  }

  const point = {
    id:
      ports.effects.now().toString() +
      ports.effects.random
        .call(void 0)
        .toString(36)
        .substring(2, 7),
    名称: pointName,
    层数: ports.world.currentFloor,
    x: actor.position.x,
    y: actor.position.y,
  };

  ports.world.teleportPoints.push(point);
  ports.effects.notify.call(void 0, `传送点 "${point.名称}" 已保存！`, '成功');
}

export function deleteTeleportPoint(pointId, ports) {
  const index = ports.world.teleportPoints.findIndex((point) => point.id === pointId);
  if (index !== -1) {
    const deletedName = ports.world.teleportPoints[index].名称;
    ports.world.teleportPoints.splice(index, 1);
    ports.effects.notify.call(void 0, `传送点 "${deletedName}" 已删除。`, '成功');
  }
}

export function executeTeleportPoint(actor, pointId, ports) {
  if (ports.world.currentWeather.includes('诡魅')) {
    ports.effects.notify.call(void 0, '诡异的气息干扰了空间传送！', '错误');
    ports.commands.closeMenu.call(void 0);
    return;
  }
  if (ports.game.survivalChallenge) {
    ports.effects.notify.call(void 0, '强大的结界阻止了传送！', '错误');
    ports.commands.closeMenu.call(void 0);
    return;
  }
  const point = ports.world.teleportPoints.find((candidate) => candidate.id === pointId);
  if (!point) {
    ports.effects.notify.call(void 0, '传送目标点无效！', '错误');
    return;
  }

  const floor = ports.world.currentFloor, dungeon = ports.world.dungeon;
  ports.commands.closeMenu.call(void 0);
  ports.effects.setTimeout.call(
    void 0,
    () => {
      if (ports.world.currentFloor !== floor || ports.world.dungeon !== dungeon ||
          !ports.world.teleportPoints.includes(point) || ports.game.survivalChallenge ||
          ports.world.currentWeather.includes('诡魅') || ports.game.mode !== '游戏中' ||
          actor.attributes?.当前生命值 <= 0) return;
      const origin = ports.world.roomMap[actor.position.y]?.[actor.position.x];
      const room = origin !== -1 && ports.world.rooms.find((entry) => entry?.id === origin);
      const leaveRoom = () => {
        if (room?.类型 === '挑战房间' && room.挑战状态?.进行中)
          ports.commands.failChallenge.call(void 0, room);
      };
      if (point.层数 === ports.world.currentFloor) {
        const targetCell = ports.world.dungeon[point.y]?.[point.x];
        if (
          targetCell &&
          ![ports.data.cellTypes.wall, ports.data.cellTypes.lockedDoor].includes(targetCell.背景类型)
        ) {
          actor.position.x = point.x;
          actor.position.y = point.y;
          if (ports.world.roomMap[point.y]?.[point.x] !== origin) leaveRoom();
          ports.effects.addLog.call(void 0, `已传送到 ${point.名称}`, '信息');
          ports.commands.updateViewport.call(void 0);
          ports.commands.render.call(void 0);
          //处理怪物回合();
          ports.commands.updateIndicators.call(void 0);
        } else {
          ports.effects.notify.call(void 0, '目标位置无法传送！可能已被阻挡。', '错误');
        }
      } else {
        leaveRoom();
        ports.commands.switchFloor.call(void 0, point.层数, false, {
          x: point.x,
          y: point.y,
        });
        ports.effects.addLog.call(void 0, `已传送到 ${point.名称}`, '信息');
      }
    },
    350,
  );
}
