export function getHudElement(document) {
  return document.querySelector('.hud');
}

export function createHudChildElement(document, tag) {
  return document.createElement(tag);
}
