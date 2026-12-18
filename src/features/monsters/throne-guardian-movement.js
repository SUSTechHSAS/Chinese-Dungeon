export function moveThroneGuardian(actor, monster, ports, moveBase) {
  const target = ports.target.resolve(actor, monster);
  if (!target) {
    monster.目标路径 = null;
    return false;
  }
  if (monster.当前阶段 === 3) {
    const distance = Math.abs(monster.x - target.position.x) + Math.abs(monster.y - target.position.y);
    if (distance < 5) {
      const escapeTarget = monster.选择逃离目标(target.position.x, target.position.y, 10, actor);
      if (escapeTarget) monster.目标路径 = monster.计算路径(escapeTarget.x, escapeTarget.y);
    } else {
      monster.目标路径 = monster.计算路径(target.position.x, target.position.y);
    }
  } else {
    monster.目标路径 = monster.计算路径(target.position.x, target.position.y);
  }
  moveBase();
}
