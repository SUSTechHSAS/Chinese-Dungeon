import { animatedDungeonPosition, drawDungeonStatus } from './dungeon-entity-view.js';
function drawPetHealth(ports, pet, 绘制逻辑X, 绘制逻辑Y) {
  if (!ports.terminal) {
    const 血条高度 = 4;
    const 血条Y = (绘制逻辑Y - ports.camera.y) * ports.cellSize - 6;
    const 宽度 = ports.cellSize;
    const 血条X = (绘制逻辑X - ports.camera.x) * ports.cellSize;

    const 血量百分比 = Math.max(
      0,
      (pet.自定义数据.get('当前生命值') / pet.自定义数据.get('最大生命值')) * 100,
    );
    ports.ctx.fillStyle = '#444';
    ports.ctx.fillRect(血条X, 血条Y, 宽度, 血条高度);
    ports.ctx.fillStyle = '#33cc33';
    ports.ctx.fillRect(血条X, 血条Y, 宽度 * (血量百分比 / 100), 血条高度);
  } else {
    ports.ctx.font = `${ports.cellSize * 0.3}px 'Courier New', monospace`;
    ports.ctx.textAlign = 'center';
    ports.ctx.textBaseline = 'bottom';
    // v1535 multiplied a 0–100 percentage by the cell count ('.'.repeat(negative) threw for any
    // healthy pet) and drew at undeclared 屏幕X/屏幕Y globals.
    const 血量比例 = Math.min(
      1,
      Math.max(0, pet.自定义数据.get('当前生命值') / pet.自定义数据.get('最大生命值')) || 0,
    );
    const 总格数 = 7;
    const 实心格数 = Math.round(血量比例 * 总格数);
    const 空心格数 = 总格数 - 实心格数;
    const 血条文本 = `[${'#'.repeat(实心格数)}${'.'.repeat(空心格数)}]`;
    ports.ctx.fillStyle = '#FFFFFF';
    ports.ctx.fillText(
      血条文本,
      (绘制逻辑X - ports.camera.x) * ports.cellSize + ports.cellSize / 2,
      (绘制逻辑Y - ports.camera.y) * ports.cellSize,
    );
  }
}
function drawVisiblePet(ports, pet, readStatus, position) {
  const [绘制逻辑X, 绘制逻辑Y] = position ? position() : animatedDungeonPosition(ports, pet);
  if ((绘制逻辑X !== pet.x || 绘制逻辑Y !== pet.y) && ports.effects.getIsCellVisible &&
      !Reflect.apply(ports.effects.getIsCellVisible(ports.actor), undefined, [
        Math.round(绘制逻辑X), Math.round(绘制逻辑Y),
      ])) return;
  const 宠物屏幕X = (绘制逻辑X - ports.camera.x + 0.5) * ports.cellSize;
  const 宠物屏幕Y = (绘制逻辑Y - ports.camera.y + 0.5) * ports.cellSize;
  ports.ctx.font = `${ports.cellSize * 0.8}px color-emoji`;
  ports.ctx.textAlign = 'center';
  ports.ctx.textBaseline = 'middle';
  ports.ctx.fillStyle = pet.颜色表[pet.颜色索引] || '#FFFFFF';
  ports.ctx.shadowColor = pet.颜色表[pet.颜色索引] || '#FFFFFF';
  ports.ctx.shadowBlur = 10;
  Reflect.apply(ports.effects.getDrawIcon(ports.actor), undefined, [
    ports.ctx,
    pet.显示图标,
    宠物屏幕X,
    宠物屏幕Y,
    ports.cellSize * 0.8,
    ports.ctx.fillStyle,
  ]);
  ports.ctx.shadowBlur = 0;
  const 宠物状态 = readStatus ? readStatus() : ports.actor.petStatuses.get(pet);
  if (宠物状态) drawDungeonStatus(ports, 宠物状态, 宠物屏幕X, 宠物屏幕Y);
  drawPetHealth(ports, pet, 绘制逻辑X, 绘制逻辑Y);
}
function drawPet(ports, pet, readStatus, position) {
  const 宠物所在房间ID = ports.world.房间地图[pet?.y]?.[pet?.x];
  const 宠物所在房间 = 宠物所在房间ID !== -1 ? ports.world.房间列表[宠物所在房间ID] : null;
  if (
    pet &&
    pet.是否已放置 &&
    pet.层数 == ports.world.当前层数 &&
    (!(
      ports.actor.statuses.some((s) => s.类型 === '失明') ||
      ports.world.当前天气效果.includes('深夜') ||
      (宠物所在房间 && 宠物所在房间.类型 === '黑暗房间' && ports.mode !== '地图编辑器')
    ) ||
      Reflect.apply(ports.effects.getIsLit(ports.actor), undefined, [pet.x, pet.y])) &&
    !(
      ports.world.地牢生成方式 === 'cave' &&
      !ports.actor.revealedCells.has(`${pet.x},${pet.y}`) &&
      ports.mode !== '地图编辑器' &&
      !ports.actor.attributes.透视
    ) &&
    (!ports.effects.getIsCellVisible ||
      Reflect.apply(ports.effects.getIsCellVisible(ports.actor), undefined, [pet.x, pet.y]))
  )
    drawVisiblePet(ports, pet, readStatus, position);
}
export function drawDungeonPets(ports) {
  ports.actor.activePets.forEach((pet) => drawPet(ports, pet));
  const remote = ports.effects.getRemotePets
    ? Reflect.apply(ports.effects.getRemotePets(ports.actor), undefined, [])
    : [];
  for (const entry of remote) drawPet(ports, entry.pet, () => entry.status, entry.position);
}
