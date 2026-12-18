function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Giant actor does not match ports');
}

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

export function attackGiantProjectile(actor, monster, ports) {
  assertActor(actor, ports);
  const monsterCurrent = ports.isCurrentMonster ?? (() => true);
  if (!monsterCurrent()) return false;
  const target = invoke(ports.effects.getSkillTarget, actor, [monster]);
  if (!target) return false;
  const targetCurrent = ports.captureTargetActor?.(target.actor) ?? (() => true);
  const current = monsterCurrent;
  if (!targetCurrent()) return false;
  if (monster.攻击冷却回合剩余 > 0) return false;
  const distance = Math.abs(monster.x - target.position.x) + Math.abs(monster.y - target.position.y);
  if (distance > 5) return false;

  const path = invoke(ports.effects.getProjectilePath, actor, [
    monster.x,
    monster.y,
    target.position.x,
    target.position.y,
    15,
    true,
  ]);
  if (!path || path.length <= 1) return false;

  const projectilePath = path.slice(0, 5);
  if (projectilePath.length === 0) return false;
  const currentVictims = () =>
    [...new Set(ports.listProjectileTargets?.() ?? [target.actor])].map((body) => ({
      body,
      position: body.position,
      // The launched target keeps its original lease; a newly captured lease could re-hit it
      // after revival. Other bodies get a fresh lease so the shared projectile can still hit them.
      current: body === target.actor ? targetCurrent : (ports.captureTargetActor?.(body) ?? (() => true)),
    }));
  projectilePath.forEach((node, index) => {
    invoke(ports.effects.getTimeout, actor, [
      () => {
        if (!current()) return;
        const headCells = [
          { x: node.x, y: node.y },
          { x: node.x + 1, y: node.y },
          { x: node.x, y: node.y + 1 },
          { x: node.x + 1, y: node.y + 1 },
        ];
        invoke(ports.effects.getCellEffect, actor, [headCells, 'FFA500', 0]);
        if (!current()) return;
        const victims = currentVictims();
        headCells.forEach((position) => {
          for (const victim of victims)
            if (
              current() &&
              victim.current() &&
              victim.position.x === position.x &&
              victim.position.y === position.y
            )
              invoke(ports.effects.getPlayerDamage, actor, [monster.攻击力 * 0.8, monster, victim.body]);
        });

        if (index === projectilePath.length - 1) {
          invoke(ports.effects.getTimeout, actor, [
            () => {
              if (!current()) return;
              const radius = 2;
              const centerX = node.x;
              const centerY = node.y;
              for (let dy = -radius; dy <= radius; dy++) {
                for (let dx = -radius; dx <= radius; dx++) {
                  if (current() && Math.abs(dx) + Math.abs(dy) <= radius)
                    invoke(ports.effects.getCellEffect, actor, [
                      [{ x: centerX + dx, y: centerY + dy }],
                      'A52A2A',
                    ]);
                }
              }

              for (const victim of currentVictims())
                if (
                  current() &&
                  victim.current() &&
                  Math.abs(victim.position.x - centerX) + Math.abs(victim.position.y - centerY) <= radius
                )
                  invoke(ports.effects.getPlayerDamage, actor, [monster.攻击力 * 1.2, monster, victim.body]);
            },
            150,
          ]);
        }
      },
      index * 120,
    ]);
  });

  monster.攻击冷却回合剩余 = monster.攻击冷却;
  return true;
}
