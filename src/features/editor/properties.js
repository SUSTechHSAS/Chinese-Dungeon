import { prepareLocalEditorRooms } from '../../application/editor-map-io.js';

import { openLocalSubpropertyEditor } from '../../application/editor-subproperty.js';

/**
 * features/editor/properties
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/editor/properties';

export function install($game) {
  // Original statement 967, HTML line 58899
  $game.defineFunction('处理房间状态', function 处理房间状态() {
    return prepareLocalEditorRooms($game);
  });

  // Original statement 968, HTML line 58916
  $game.defineFunction('打开子属性编辑器', function 打开子属性编辑器(父对象, 属性键, 选项 = {}) {
    return openLocalSubpropertyEditor($game, 父对象, 属性键, 选项);
  });
}
