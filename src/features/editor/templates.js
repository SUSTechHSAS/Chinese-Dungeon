import { getLocalEditorTemplatePorts } from '../../application/editor-template.js';
import { prepareEditorTemplate, completeEditorTemplate } from './floor-template.js';

import { returnToLocalEditor } from '../../application/editor-playtest.js';

/**
 * features/editor/templates
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/editor/templates';

export function install($game) {
  // Original statement 931, HTML line 56896
  $game.defineFunction('generateDungeonTemplate', async function generateDungeonTemplate() {
    const ports = getLocalEditorTemplatePorts($game);
    const operation = prepareEditorTemplate(ports);
    if (!operation) return;
    if (operation.wait) await operation.pending;
    completeEditorTemplate(ports, operation.level);
  });

  // Original statement 932, HTML line 56981
  $game.defineFunction('返回编辑器模式', function 返回编辑器模式() {
    return returnToLocalEditor($game);
  });
}
