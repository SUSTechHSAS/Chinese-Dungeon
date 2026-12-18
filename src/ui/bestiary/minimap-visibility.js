/** Apply the frozen small-screen minimap visibility rule through explicit UI ports. */
export function hideBestiaryMinimapOnSmallScreen(ports) {
  if (ports.window.innerWidth < 769) ports.document.getElementById('小地图容器').classList.add('隐藏');
}
