/**
 * Shared world mutations used by dialogue actions.  The rule returns the changed state so an
 * application adapter can keep the shared-world write separate from actor-facing effects.
 */
export function toggleDialogueSwitchState(world, switchType) {
  if (switchType === 'rb') {
    world.红蓝开关状态 = world.红蓝开关状态 === '红' ? '蓝' : '红';
    return { key: '红蓝开关状态', state: world.红蓝开关状态 };
  }
  if (switchType === 'gp') {
    world.绿紫开关状态 = world.绿紫开关状态 === '绿' ? '紫' : '绿';
    return { key: '绿紫开关状态', state: world.绿紫开关状态 };
  }
  return null;
}

/**
 * Remove only the cell that still points at this NPC. The item-cell check is intentionally kept
 * here with the world mutation; the actor-facing cell effect is supplied by the application port.
 */
export function selfDestructDialogueNpc(world, data, npc) {
  const x = npc?.x ?? null;
  const y = npc?.y ?? null;
  let cleared = false;
  if (x !== null && y !== null) {
    const cell = world?.地牢?.[y]?.[x];
    if (cell && cell.关联物品 === npc) {
      cell.关联物品 = null;
      if (cell.类型 === data?.单元格类型?.物品) cell.类型 = null;
      cleared = true;
    }
  }
  return { x, y, cleared };
}
