export function setSharedLevelMenuVisible(visible, ports) {
  const menu = ports.getMainMenuElement();
  menu.style.display = visible ? 'flex' : 'none';
}

export function getSharedLevelMainMenuElement(document) {
  return document.getElementById('主菜单容器');
}

export function getSharedLevelDocumentTitle(document) {
  return document.title;
}
