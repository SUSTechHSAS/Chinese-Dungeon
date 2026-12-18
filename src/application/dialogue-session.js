import { getLocalDialoguePorts, warnLocalDialogueRejection } from './dialogue.js';

import { resolveDialogueSessionCapabilityProvider } from './player-dialogue-session-selectors.js';
import {
  resolveDialogueActionPorts,
  supportsRemoteDialogueConfiguration,
} from './player-dialogue-action-selectors.js';
import {
  dialogueSelfDestructCapabilityNames,
  dialogueWorldCapabilityNames,
  resolveDialogueWorldPorts,
} from './player-dialogue-world-selectors.js';
import { showDialogue } from '../ui/dialogue/view.js';
import { getLocalActor } from './actor-directory.js';

export const id = 'application/dialogue-session';

function containsDialogueAction(actions, type) {
  return (
    Array.isArray(actions) &&
    actions.some((action) => {
      if (!action || typeof action !== 'object') return false;
      if (action.type === type && (type !== 'giveItem' || action.itemClass)) return true;
      return (
        containsDialogueAction(action.actions, type) ||
        containsDialogueAction(action.defaultActions, type) ||
        containsDialogueAction(action.branches, type) ||
        containsDialogueAction(action.options, type)
      );
    })
  );
}

function dialogueNeedsActionPorts(config) {
  if (!Array.isArray(config)) return false;
  return containsDialogueAction(config, 'giveItem');
}

function dialogueNeedsWorldPorts(config) {
  return Array.isArray(config) && containsDialogueAction(config, 'toggleSwitch');
}

function dialogueNeedsSelfDestructPorts(config) {
  return Array.isArray(config) && containsDialogueAction(config, 'selfDestruct');
}

/** Resolve local compatibility or a registered non-local dialogue provider for one explicit actor. */
export function openDialogueSessionForRuntime(runtime, 对话配置, npc实例, actor = null) {
  const local = getLocalActor(runtime);
  if (actor == null || actor === local)
    return showDialogue(getLocalDialoguePorts(runtime), 对话配置, npc实例);
  const provider = resolveDialogueSessionCapabilityProvider(runtime, actor, local);
  if (!provider) {
    warnLocalDialogueRejection(
      runtime,
      `显示对话界面：拒绝把会话打开给未装配的非本地玩家 ${String(actor?.id)}`,
    );
    return false;
  }
  if (!supportsRemoteDialogueConfiguration(对话配置)) {
    warnLocalDialogueRejection(
      runtime,
      `显示对话界面：拒绝执行未迁移对话动作的非本地玩家 ${String(actor?.id)}`,
    );
    return false;
  }
  const needsActionPorts = dialogueNeedsActionPorts(对话配置);
  const itemPorts = needsActionPorts ? resolveDialogueActionPorts(runtime, actor, local) : null;
  if (needsActionPorts && !itemPorts) {
    warnLocalDialogueRejection(
      runtime,
      `显示对话界面：拒绝执行未装配对话物品动作的非本地玩家 ${String(actor?.id)}`,
    );
    return false;
  }
  const needsWorldPorts = dialogueNeedsWorldPorts(对话配置);
  const worldPorts = needsWorldPorts
    ? resolveDialogueWorldPorts(runtime, actor, local, dialogueWorldCapabilityNames)
    : null;
  if (needsWorldPorts && !worldPorts) {
    warnLocalDialogueRejection(
      runtime,
      `显示对话界面：拒绝执行未装配共享开关能力的非本地玩家 ${String(actor?.id)}`,
    );
    return false;
  }
  const selfDestructPorts = dialogueNeedsSelfDestructPorts(对话配置)
    ? resolveDialogueWorldPorts(runtime, actor, local, dialogueSelfDestructCapabilityNames)
    : null;
  if (dialogueNeedsSelfDestructPorts(对话配置) && !selfDestructPorts) {
    warnLocalDialogueRejection(
      runtime,
      `显示对话界面：拒绝执行未装配 NPC 自毁能力的非本地玩家 ${String(actor?.id)}`,
    );
    return false;
  }
  const actionPorts =
    itemPorts || worldPorts || selfDestructPorts
      ? { ...(itemPorts || {}), ...(worldPorts || {}), ...(selfDestructPorts || {}) }
      : null;
  return provider.openDialogue(actor, 对话配置, npc实例, actionPorts);
}
