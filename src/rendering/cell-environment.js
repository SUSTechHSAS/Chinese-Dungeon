// Terminal glyphs are literal cell art, not the world-map palette.
const environments = Object.freeze(
  [
    ['水', '~', '#3498DB'],
    ['草地', '"', '#2ECC71'],
    ['冰', '*', '#A9CCE3'],
    ['岩浆', '≈', '#FF4500'],
    ['血冰', 'x', '#E74C3C'],
    ['血水', '≈', '#800000'],
    ['药水水域', '≈', null],
  ].map(Object.freeze),
);
export function drawTerminalCellEnvironment(ports, cell, draw) {
  for (const [key, glyph, color] of environments) {
    if (cell.环境 !== ports.data.环境类型[key]) continue;
    draw(glyph, key === '药水水域' ? cell.药水数据?.药水颜色 || '#FFFFFF' : color);
    return true;
  }
  return false;
}
/** Shared graphical palette; terminal cell art and terminal map art remain distinct. */
export function graphicalCellEnvironment(ports, cell) {
  const environment = cell.环境;
  for (const [key] of environments) {
    if (environment !== ports.data.环境类型[key]) continue;
    const color = key === '药水水域' ? cell.药水数据?.药水颜色 || '#FFFFFF' : ports.data.绘图常量.颜色[key];
    return { character: undefined, color };
  }
  return null;
}
export function graphicalCellEnvironmentColor(ports, cell) {
  const appearance = graphicalCellEnvironment(ports, cell);
  return appearance ? appearance.color : '#1a1a1a';
}
