/**
 * features/dialogue/session
 * Dialogue node selection and the personal movement lock. Node data comes from the caller;
 * only the selected actor is locked or unlocked.
 */

/** The original resolves the node lazily on every render; the cursor itself lives in the view. */
export function findDialogueNode(configuration, nodeId) {
  return configuration.find((node) => node.id === nodeId);
}

/**
 * Branch order is the dialogue's own priority rule: the first matching branch wins and the
 * default path runs only when none matched. Actions run before the next id is read.
 */
export function resolveDialogueSubmission(node, value, runActions) {
  if (node.branches) {
    for (const branch of node.branches) {
      if (branch.match && value.includes(branch.match)) {
        runActions(branch.actions);
        return branch.nextId || 'end';
      }
    }
  }
  runActions(node.defaultActions);
  return node.defaultNextId || 'end';
}

/** Options share the submission order: actions first, then the target node. */
export function applyDialogueOption(option, runActions) {
  runActions(option.actions);
  return option.nextId || 'end';
}

export function lockDialogueMovement(ports) {
  ports.actor.attributes.允许移动++;
}

export function unlockDialogueMovement(ports) {
  ports.actor.attributes.允许移动--;
  ports.actor.attributes.允许移动 = Math.max(0, ports.actor.attributes.允许移动);
}
