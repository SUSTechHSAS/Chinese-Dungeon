export function drawMonsterBuffEffects(ports, monster, screenX, screenY) {
  if (monster.永久增益.length === 0 || monster.图标 === ' ' || monster.图标 === '') return;
  ports.getCtx().font = `${ports.getCellSize() * 0.4}px color-emoji`;
  ports.getCtx().textAlign = 'right';
  ports.getCtx().textBaseline = 'top';
  const offsetX = ports.getCellSize() * 0.45;
  const offsetY = -ports.getCellSize() * 0.45;
  monster.永久增益.forEach((buff, index) => {
    if (!buff.图标) return;
    const x = screenX + offsetX;
    const y = screenY + offsetY + index * ports.getCellSize() * 0.4;
    ports.getCtx().fillText(buff.图标, x, y);
  });
}
