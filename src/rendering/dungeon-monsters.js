import {
  animatedDungeonPosition,
  drawDirectionalDungeonIcon,
  drawDungeonStatus,
} from './dungeon-entity-view.js';
import { drawInVisibleGridCells } from './grid-visibility-clip.js';

function isMonsterCellVisible(ports, x, y) {
  if (ports.effects.getIsCellVisible)
    return Reflect.apply(ports.effects.getIsCellVisible(ports.actor), undefined, [x, y]);
  const roomId = ports.world.房间地图[y]?.[x];
  const room = roomId !== -1 ? ports.world.房间列表[roomId] : null;
  return (
    (roomId === -1 ||
      ports.actor.visitedRooms.has(roomId) ||
      (ports.actor.attributes.透视 &&
        !ports.world.当前天气效果.includes('诡魅') &&
        !ports.world.当前天气效果.includes('深夜')) ||
      ports.mode === '图鉴' ||
      ports.mode === '地图编辑器') &&
    (!(
      ports.actor.statuses.some((s) => s.类型 === '失明') ||
      (ports.world.当前天气效果.includes('深夜') && ports.mode !== '地图编辑器') ||
      (room && room.类型 === '黑暗房间' && ports.mode !== '地图编辑器')
    ) ||
      Reflect.apply(ports.effects.getIsLit(ports.actor), undefined, [x, y])) &&
    !(
      ports.world.地牢生成方式 === 'cave' &&
      !ports.actor.revealedCells.has(`${x},${y}`) &&
      ports.mode !== '地图编辑器' &&
      !ports.actor.attributes.透视
    )
  );
}

function drawMonsterAppearance(ports, 怪物实例, 怪物屏幕X, 怪物屏幕Y, 怪物图标大小) {
  if (ports.terminal) {
    ports.ctx.fillStyle = 怪物实例.受击动画 ? '#FF0000' : 怪物实例.颜色 || '#FFFFFF';
    ports.ctx.font = `bold ${怪物图标大小}px 'Courier New', monospace`;
    ports.ctx.textAlign = 'center';
    ports.ctx.textBaseline = 'middle';
    // The health bar is drawn once in drawMonsterDetails; v1535 drew it twice in terminal mode.
    ports.ctx.fillText(怪物实例.图标, 怪物屏幕X, 怪物屏幕Y);
  } else {
    ports.ctx.textAlign = 'center';
    ports.ctx.textBaseline = 'middle';
    if (怪物实例.受击动画 && !(怪物实例 instanceof ports.types.蜈蚣部位)) {
      ports.ctx.fillStyle = '#FF0000';
    } else {
      ports.ctx.fillStyle = 怪物实例.颜色 || '#FFFFFF';
    }

    let monsterKey = 怪物实例.图标;
    if (怪物实例 instanceof ports.types.水怪 && ports.mode === '地图编辑器') {
      monsterKey = ports.icons.水怪;
    }

    if (怪物实例 instanceof ports.types.巡逻怪物) {
      drawDirectionalDungeonIcon(
        ports,
        monsterKey,
        怪物屏幕X,
        怪物屏幕Y,
        怪物图标大小,
        () => 怪物实例.巡逻方向,
        true,
      );
    } else if (怪物实例 instanceof ports.types.蜈蚣怪物) {
      drawDirectionalDungeonIcon(
        ports,
        monsterKey,
        怪物屏幕X,
        怪物屏幕Y,
        怪物图标大小,
        () => 怪物实例.朝向,
        false,
      );
    } else {
      Reflect.apply(ports.effects.getDrawIcon(ports.actor), undefined, [
        ports.ctx,
        monsterKey,
        怪物屏幕X,
        怪物屏幕Y,
        怪物图标大小,
        ports.ctx.fillStyle,
      ]);
    }
  }
}
function drawMonsterDetails(ports, 怪物实例, 怪物屏幕X, 怪物屏幕Y, 绘制逻辑X, 绘制逻辑Y) {
  怪物实例.绘制增益效果(怪物屏幕X, 怪物屏幕Y);
  const 怪物当前状态 = ports.world.怪物状态表.get(怪物实例);
  if (怪物当前状态) {
    drawDungeonStatus(ports, 怪物当前状态, 怪物屏幕X, 怪物屏幕Y);
  } else if (怪物实例.强化 && 怪物实例.类型 != '伪装怪物' && 怪物实例.图标 !== '' && 怪物实例.图标 !== ' ') {
    ports.ctx.fillStyle = '#FF0000';
    ports.ctx.font = `${ports.cellSize * 0.5}px Arial`;
    const 强化标记X = 怪物屏幕X + ports.cellSize * 0.3;
    const 强化标记Y = 怪物屏幕Y - ports.cellSize * 0.3;
    ports.ctx.fillText('强', 强化标记X, 强化标记Y);
  }
  if (ports.mode !== '地图编辑器') 怪物实例.绘制血条();
  if (ports.developer && 怪物实例.当前格 !== null && 怪物实例.当前格 !== undefined) {
    const currentCellTypeString = Reflect.apply(ports.effects.getCellTypeName(ports.actor), undefined, [
      怪物实例.当前格,
    ]);
    if (currentCellTypeString) {
      const screenXForText = (绘制逻辑X - ports.camera.x) * ports.cellSize;
      const screenYForText = (绘制逻辑Y - ports.camera.y) * ports.cellSize;
      ports.ctx.font = `${ports.cellSize * 0.5}px Arial`;
      ports.ctx.fillStyle = '#FF69B4'; // Hot Pink
      ports.ctx.textAlign = 'left';
      ports.ctx.textBaseline = 'top';
      ports.ctx.fillText(currentCellTypeString, screenXForText + 2, screenYForText + 2);
    }
  }
}
function drawVisibleMonster(ports, 怪物实例, 绘制逻辑X, 绘制逻辑Y) {
  let 怪物屏幕X, 怪物屏幕Y, 怪物图标大小;
  const span = 怪物实例 instanceof ports.types.巨人怪物 ? 2 : 1;
  if (span === 2) {
    怪物屏幕X = (绘制逻辑X - ports.camera.x + 1) * ports.cellSize;
    怪物屏幕Y = (绘制逻辑Y - ports.camera.y + 1) * ports.cellSize;
    怪物图标大小 = ports.cellSize * 1.8;
  } else {
    怪物屏幕X = (绘制逻辑X - ports.camera.x + 0.5) * ports.cellSize;
    怪物屏幕Y = (绘制逻辑Y - ports.camera.y + 0.5) * ports.cellSize;
    怪物图标大小 = ports.cellSize * 0.8;
  }
  return drawInVisibleGridCells(
    { ctx: ports.ctx, cellSize: ports.cellSize, offsetX: ports.camera.x, offsetY: ports.camera.y },
    {
      left: Math.floor(绘制逻辑X),
      top: Math.floor(绘制逻辑Y),
      right: Math.ceil(绘制逻辑X + span),
      bottom: Math.ceil(绘制逻辑Y + span),
    },
    (x, y) => isMonsterCellVisible(ports, x, y),
    () => {
      drawMonsterAppearance(ports, 怪物实例, 怪物屏幕X, 怪物屏幕Y, 怪物图标大小);
      drawMonsterDetails(ports, 怪物实例, 怪物屏幕X, 怪物屏幕Y, 绘制逻辑X, 绘制逻辑Y);
    },
  );
}
export function drawDungeonMonsters(ports, 缓冲区域) {
  ports.world.所有怪物.forEach((怪物实例) => {
    if (怪物实例 instanceof ports.types.巨人部位) return;
    const [绘制逻辑X, 绘制逻辑Y] = animatedDungeonPosition(ports, 怪物实例);
    const 怪物视口X = 绘制逻辑X - ports.camera.offsetX;
    const 怪物视口Y = 绘制逻辑Y - ports.camera.offsetY;
    if (
      怪物视口X >= -缓冲区域 &&
      怪物视口X < ports.camera.size + 缓冲区域 &&
      怪物视口Y >= -缓冲区域 &&
      怪物视口Y < ports.camera.size + 缓冲区域 &&
      (怪物实例.隐身中 ?? false) === false
    )
      drawVisibleMonster(ports, 怪物实例, 绘制逻辑X, 绘制逻辑Y);
  });
}
