function isRoomVisible(ports, monster) {
  const id = ports.world.房间地图[monster.y][monster.x];
  return id === -1 || (ports.hasViewedRoom?.(id) ?? ports.world.已访问房间.has(id));
}

export function drawMonsterHealthBar(ports, monster, 隐藏血条 = false) {
  if (
    隐藏血条 ||
    monster?.永久增益?.some((b) => b.类型 === '永久隐身') ||
    monster.图标 === ' ' ||
    monster.图标 === ''
  ) {
    return;
  }
  if (ports.game.命令行模式开启) {
    const 动画状态 = ports.world.怪物动画状态.get(monster);
    let 绘制逻辑X = monster.x;
    let 绘制逻辑Y = monster.y;
    if (动画状态?.正在动画) {
      绘制逻辑X = 动画状态.视觉X !== undefined ? 动画状态.视觉X : monster.x;
      绘制逻辑Y = 动画状态.视觉Y !== undefined ? 动画状态.视觉Y : monster.y;
    }
    const 屏幕X = (绘制逻辑X - ports.render.当前相机X) * ports.game.单元格大小;
    const 屏幕Y = (绘制逻辑Y - ports.render.当前相机Y) * ports.game.单元格大小;
    const 活跃且区域可见 =
      monster.状态 === ports.data.怪物状态.活跃 &&
      isRoomVisible(ports, monster);
    if (活跃且区域可见) {
      ports.ctx.font = `${ports.game.单元格大小 * 0.3}px 'Courier New', monospace`;
      ports.ctx.textAlign = 'center';
      ports.ctx.textBaseline = 'bottom';
      const 血量百分比 = Math.max(0, monster.当前生命值 / monster.生命值);
      const 总格数 = 7;
      const 实心格数 = Math.round(血量百分比 * 总格数);
      const 空心格数 = Math.max(0, 总格数 - 实心格数);
      let 血条文本 = `Lv.${monster.等级} [${'#'.repeat(实心格数)}${'.'.repeat(空心格数)}]`;
      if (monster.等级 == 1) {
        血条文本 = `[${'#'.repeat(实心格数)}${'.'.repeat(空心格数)}]`;
      }

      ports.ctx.fillStyle = '#FFFFFF';
      ports.ctx.fillText(血条文本, 屏幕X + ports.game.单元格大小 / 2, 屏幕Y);
    }
    return;
  }
  const 怪物所在房间 =
    ports.world.房间地图[monster.y]?.[monster.x] !== -1
      ? ports.world.房间列表[ports.world.房间地图[monster.y][monster.x]]
      : null;
  if (
    (ports.world.当前天气效果.includes('深夜') &&
      !ports.rules.lighting.是否在光源范围内.call(void 0, monster.x, monster.y)) ||
    (怪物所在房间?.类型 === '黑暗房间' &&
      !ports.rules.lighting.是否在光源范围内.call(void 0, monster.x, monster.y))
  ) {
    return;
  }
  const 动画状态 = ports.world.怪物动画状态.get(monster);
  let 绘制逻辑X = monster.x;
  let 绘制逻辑Y = monster.y;
  const 正在动画 = 动画状态?.正在动画;

  if (正在动画) {
    绘制逻辑X = 动画状态.视觉X !== undefined ? 动画状态.视觉X : monster.x;
    绘制逻辑Y = 动画状态.视觉Y !== undefined ? 动画状态.视觉Y : monster.y;
  }

  const 屏幕X = (绘制逻辑X - ports.render.当前相机X) * ports.game.单元格大小;
  const 屏幕Y = (绘制逻辑Y - ports.render.当前相机Y) * ports.game.单元格大小;
  const 宽度 = ports.game.单元格大小;

  const 活跃且区域可见 =
    monster.状态 === ports.data.怪物状态.活跃 &&
    isRoomVisible(ports, monster);

  if (活跃且区域可见) {
    if (monster.等级 > 1) {
      const 等级文本 = `Lv.${monster.等级}`;
      const 等级字体大小 = ports.game.单元格大小 * 0.35;
      ports.ctx.font = `bold ${等级字体大小}px "HarmonyOS Sans SC", "MiSans", system-ui`;
      ports.ctx.fillStyle = monster.强化 ? '#FFD700' : '#FFFFFF'; // 精英/强化怪物等级用金色显示
      ports.ctx.textAlign = 'left';
      ports.ctx.textBaseline = 'bottom';
      ports.ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ports.ctx.shadowBlur = 3;
      ports.ctx.fillText(等级文本, 屏幕X, 屏幕Y - 10);
      ports.ctx.shadowBlur = 0; // 重置阴影
    }
    const 血条高度 = 4;
    const 血条Y = 屏幕Y - 8;
    const 血条背景色 = '#444';
    const 血条前景色 = '#f00';

    ports.ctx.save();
    ports.ctx.fillStyle = 血条背景色;
    ports.ctx.fillRect(屏幕X, 血条Y, 宽度, 血条高度);

    const 血量百分比 = Math.max(0, (monster.当前生命值 / monster.生命值) * 100);
    ports.ctx.fillStyle = 血条前景色;
    ports.ctx.fillRect(屏幕X, 血条Y, 宽度 * (血量百分比 / 100), 血条高度);
    ports.ctx.restore();
  }
}

export function drawSkeletonMinionHealthBar(ports, monster, _隐藏 = false) {
  if (ports.game.命令行模式开启) {
    const 动画状态 = ports.world.怪物动画状态.get(monster);
    let 绘制逻辑X = monster.x;
    let 绘制逻辑Y = monster.y;
    if (动画状态?.正在动画) {
      绘制逻辑X = 动画状态.视觉X !== undefined ? 动画状态.视觉X : monster.x;
      绘制逻辑Y = 动画状态.视觉Y !== undefined ? 动画状态.视觉Y : monster.y;
    }
    const 屏幕X = (绘制逻辑X - ports.render.当前相机X) * ports.game.单元格大小;
    const 屏幕Y = (绘制逻辑Y - ports.render.当前相机Y) * ports.game.单元格大小;
    const 活跃且区域可见 =
      monster.状态 === ports.data.怪物状态.活跃 &&
      isRoomVisible(ports, monster);
    if (活跃且区域可见) {
      ports.ctx.font = `${ports.game.单元格大小 * 0.3}px 'Courier New', monospace`;
      ports.ctx.textAlign = 'center';
      ports.ctx.textBaseline = 'bottom';
      const 血量百分比 = Math.max(0, monster.当前生命值 / monster.生命值);
      const 总格数 = 7;
      const 实心格数 = Math.round(血量百分比 * 总格数);
      const 空心格数 = Math.max(0, 总格数 - 实心格数);
      const 血条文本 = `[${'#'.repeat(实心格数)}${'.'.repeat(空心格数)}]`;
      ports.ctx.fillStyle = '#FFFFFF';
      ports.ctx.fillText(血条文本, 屏幕X + ports.game.单元格大小 / 2, 屏幕Y);
    }
    return;
  }
  const 动画状态 = ports.world.怪物动画状态.get(monster);
  let 绘制逻辑X = monster.x;
  let 绘制逻辑Y = monster.y;
  const 正在动画 = 动画状态?.正在动画;

  if (正在动画) {
    绘制逻辑X = 动画状态.视觉X !== undefined ? 动画状态.视觉X : monster.x;
    绘制逻辑Y = 动画状态.视觉Y !== undefined ? 动画状态.视觉Y : monster.y;
  }

  const 屏幕X = (绘制逻辑X - ports.render.当前相机X) * ports.game.单元格大小;
  const 屏幕Y = (绘制逻辑Y - ports.render.当前相机Y) * ports.game.单元格大小;
  const 宽度 = ports.game.单元格大小;

  const 血条高度 = 4;
  const 血条Y = 屏幕Y - 8;
  const 血条背景色 = '#444';
  const 血条前景色 = '#90ee90';

  ports.ctx.save();
  ports.ctx.fillStyle = 血条背景色;
  ports.ctx.fillRect(屏幕X, 血条Y, 宽度, 血条高度);
  const 血量百分比 = Math.max(0, (monster.当前生命值 / monster.生命值) * 100);
  ports.ctx.fillStyle = 血条前景色;
  ports.ctx.fillRect(屏幕X, 血条Y, 宽度 * (血量百分比 / 100), 血条高度);
  ports.ctx.restore();
}

export function removeMonsterHealthBar(monster) {
  if (monster.血条元素) monster.血条元素.remove();
}

export function hideMonsterHealthBar(monster) {
  if (monster.血条元素) monster.血条元素.style.display = 'none';
}
