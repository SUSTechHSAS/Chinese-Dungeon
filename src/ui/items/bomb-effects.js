export function enqueueBombExplosion(ui, blastCells, radius) {
  blastCells.sort((a, b) => a.距离 - b.距离);
  ui.待显示爆炸范围.push({ 爆炸范围: blastCells, 范围: radius });
}
