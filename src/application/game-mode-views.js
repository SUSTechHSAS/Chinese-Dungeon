import { getModeMenuElement } from '../ui/menu/mode-menu.js';

export function getGameModeView(runtime, id) {
  return getModeMenuElement(runtime.platform.document, id);
}
