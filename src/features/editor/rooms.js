import { createLocalEditorRoom } from '../../application/editor-regions.js';

/** Legacy room creation delegates to the explicit world-edit model. */
export const id = 'features/editor/rooms';

export function install($game) {
  // Original statement 933, HTML line 57026
  $game.defineFunction('创建并放置房间', function 创建并放置房间(x1, y1, x2, y2) {
    return createLocalEditorRoom($game, x1, y1, x2, y2);
  });
}
