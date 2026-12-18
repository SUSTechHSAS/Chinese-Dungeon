import { roundDurability } from './durability.js';
import { settleWeaponUse } from '../combat/weapon-usage.js';
import { assertItemOwner } from './ownership.js';
import { readWeaponStat, weaponSettlementOptions } from '../combat/weapon-stats.js';
import {
  canWeaponAttackTarget,
  invokeWeaponMethod,
  selectWeaponTargetDamage,
} from '../combat/weapon-calls.js';

function assertActor(actor, ports, item) {
  if (!actor || actor !== ports.actor || !actor.position) {
    throw new TypeError('Mage staff requires this runtime local actor');
  }
  assertItemOwner(actor, item);
  ports.scope?.check();
}

function call(effect, args) {
  return Reflect.apply(effect, void 0, args);
}

function hitActiveMonster(actor, item, cell, ports) {
  if (
    cell?.关联怪物 &&
    cell.类型 === ports.data.monsterCellType &&
    cell.关联怪物?.状态 === ports.data.activeMonsterState &&
    (!ports.scope || canWeaponAttackTarget(ports.scope, cell.关联怪物))
  ) {
    if (ports.scope) {
      const target = cell.关联怪物;
      invokeWeaponMethod(
        ports.scope,
        target,
        selectWeaponTargetDamage(ports.scope, target),
        [readWeaponStat(ports.scope, item, 'getWeaponAttackPower', '攻击力'), item],
        target,
      );
    } else cell.关联怪物.受伤(item.攻击力, item);
    return true;
  }
  return false;
}

function planWizardPath(path, ports) {
  call(ports.effects.planCellEffects, [path]);
}

export function attackWithWizardStaff(actor, item, userPosition, ports) {
  assertActor(actor, ports, item);
  const user = userPosition ?? actor.position;
  if (ports.canStart && !ports.canStart(user)) return false;
  const attackMode = Math.floor(call(ports.effects.random, []) * 4);
  let directions = [];

  switch (attackMode) {
    case 0:
      directions = [
        { dx: 0, dy: -1 },
        { dx: 0, dy: 1 },
        { dx: -1, dy: 0 },
        { dx: 1, dy: 0 },
      ];
      break;
    case 1:
      directions = [
        { dx: -1, dy: -1 },
        { dx: 1, dy: -1 },
        { dx: -1, dy: 1 },
        { dx: 1, dy: 1 },
      ];
      break;
    case 2:
    case 3: {
      const baseDirections = [
        { dx: 0, dy: -1 },
        { dx: 1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: -1, dy: 0 },
      ];
      const clockwise = [
        { dx: 1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: -1 },
      ];
      const counterClockwise = [
        { dx: 0, dy: -1 },
        { dx: -1, dy: 0 },
        { dx: 0, dy: 1 },
        { dx: 1, dy: 0 },
      ];

      baseDirections.forEach((startDirection) => {
        let direction = startDirection;
        let x = user.x;
        let y = user.y;
        const path = [];
        let layer = 0;
        spiral: while (
          Math.abs(x - user.x) + Math.abs(y - user.y) <=
          readWeaponStat(ports.scope, item, 'getFinalWeaponAttackRange', '最终攻击范围')
        ) {
          layer++;
          let steps = layer * 2 - 1;
          if (layer > 1) {
            const changes = attackMode === 2 ? clockwise : counterClockwise;
            let index = changes.findIndex((entry) => entry.dx === direction.dx && entry.dy === direction.dy);
            index = (index + 1) % 4;
            direction = changes[index];
            x += direction.dx;
            y += direction.dy;
            if (!call(ports.effects.canMove, [x - direction.dx, y - direction.dy, x, y])) break;
            hitActiveMonster(actor, item, ports.world.dungeon[y]?.[x], ports);
            path.push({ x, y });
            steps--;
          }
          for (let i = 0; i < steps; i++) {
            x += direction.dx;
            y += direction.dy;
            if (!call(ports.effects.canMove, [x - direction.dx, y - direction.dy, x, y])) break spiral;
            hitActiveMonster(actor, item, ports.world.dungeon[y]?.[x], ports);
            path.push({ x, y });
          }
          if (
            Math.abs(x - user.x) + Math.abs(y - user.y) >
            readWeaponStat(ports.scope, item, 'getFinalWeaponAttackRange', '最终攻击范围')
          )
            break;
        }
        planWizardPath(path, ports);
      });
      return;
    }
  }

  directions.forEach((direction) => {
    let x = user.x + direction.dx;
    let y = user.y + direction.dy;
    const path = [];
    while (
      Math.abs(x - user.x) + Math.abs(y - user.y) <=
      readWeaponStat(ports.scope, item, 'getFinalWeaponAttackRange', '最终攻击范围')
    ) {
      if (!call(ports.effects.canMove, [x - direction.dx, y - direction.dy, x, y])) break;
      const cell = ports.world.dungeon[y]?.[x];
      if (hitActiveMonster(actor, item, cell, ports)) break;
      path.push({ x, y });
      x += direction.dx;
      y += direction.dy;
    }
    planWizardPath(path, ports);
  });
}

function invokeWizardBasicAttack(actor, item, userPosition, ports) {
  const method = item.普通攻击;
  if (ports.effects.invokeWizardAttack) return ports.effects.invokeWizardAttack(method, userPosition);
  if (ports.effects.isBuiltInWizardAttack(item, method)) {
    return Reflect.apply(method, item, [userPosition, actor]);
  }
  return Reflect.apply(method, item, [userPosition]);
}

function settleWizardStaff(actor, item, ports) {
  assertItemOwner(actor, item);
  item.自定义数据.set(
    '冷却剩余',
    readWeaponStat(ports.scope, item, 'getFinalWeaponCooldown', '最终冷却回合'),
  );
  assertItemOwner(actor, item);
  ports.scope?.check();
  item.自定义数据.set(
    '耐久',
    roundDurability(item.自定义数据.get('耐久') - readWeaponStat(ports.scope, item, 'getWeaponDurabilityCost', '耐久消耗')),
  );
  assertItemOwner(actor, item);
  ports.scope?.check();
  if (item.自定义数据.get('耐久') <= 0) {
    const destroy = ports.effects.getDestroyItem(actor);
    assertItemOwner(actor, item);
    const id = item.唯一标识;
    assertItemOwner(actor, item);
    Reflect.apply(destroy, void 0, [id, true]);
    assertItemOwner(actor, item);
    const notify = ports.effects.getNotify(actor);
    assertItemOwner(actor, item);
    const message = `${item.名称} 已损坏！`;
    assertItemOwner(actor, item);
    Reflect.apply(notify, void 0, [message, '警告']);
    assertItemOwner(actor, item);
  }
}

export function useWizardStaff(actor, item, targets, paths, userPosition, ports) {
  assertActor(actor, ports, item);
  if (ports.scope?.isRetired?.()) return false;
  if (item.自定义数据.get('冷却剩余') > 0) return false;
  if (ports.canStart && !ports.canStart(userPosition ?? actor.position)) return false;
  invokeWizardBasicAttack(actor, item, userPosition ?? actor.position, ports);
  settleWizardStaff(actor, item, ports);
  call(ports.effects.refreshEquipment, []);
  return true;
}

export function useMeteorStaff(actor, item, targets, paths, userPosition, ports) {
  assertActor(actor, ports, item);
  if (item.堆叠数量 <= 0 || item.自定义数据.get('冷却剩余') > 0) return false;

  const user = userPosition ?? actor.position;
  const check = () => {
    ports.scope?.check();
    assertItemOwner(actor, item);
  };
  const range = readWeaponStat(ports.scope, item, 'getFinalWeaponAttackRange', '最终攻击范围');
  const rawCount = item.自定义数据.get('陨石数量');
  check();
  const meteorCount = ports.boundCount ? ports.boundCount(rawCount) : rawCount;
  const rawBlastRange = item.自定义数据.get('爆炸范围');
  check();
  const blastRange = ports.boundRange ? ports.boundRange(rawBlastRange) : rawBlastRange;
  if (ports.scope && (meteorCount <= 0 || blastRange <= 0)) return false;
  const candidates = [];
  const candidatePositions = new Set();

  for (let y = user.y - range; y <= user.y + range; y++) {
    for (let x = user.x - range; x <= user.x + range; x++) {
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;
      const distance = Math.abs(x - user.x) + Math.abs(y - user.y);
      if (distance > range) continue;
      const monster = ports.world.dungeon[y]?.[x]?.关联怪物;
      if (
        monster &&
        monster.状态 === ports.data.activeMonsterState &&
        canWeaponAttackTarget(ports.scope, monster)
      ) {
        if (
          call(ports.effects.checkLineOfSight, [user.x, user.y, x, y, range]) &&
          !candidatePositions.has(`${x},${y}`)
        ) {
          candidates.push(monster);
          candidatePositions.add(`${x},${y}`);
        }
      }
    }
  }

  if (candidates.length === 0) {
    call(ports.effects.notify, ['附近没有目标可供轰炸！', '错误']);
    return false;
  }

  const targetsToBomb = [];
  if (candidates.length <= meteorCount) {
    candidates.forEach((monster) => targetsToBomb.push({ x: monster.x, y: monster.y, 权重: 5 }));
  } else {
    const candidatePoints = new Map();
    candidates.forEach((monster) => {
      for (let dy = -blastRange; dy <= blastRange; dy++) {
        for (let dx = -blastRange; dx <= blastRange; dx++) {
          const x = monster.x + dx;
          const y = monster.y + dy;
          if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;
          const cell = ports.world.dungeon[y]?.[x];
          if (cell && ports.data.bombBackgroundTypes.includes(cell.背景类型) && !cell.关联物品?.阻碍怪物) {
            const key = `${x},${y}`;
            if (!candidatePoints.has(key)) candidatePoints.set(key, { x, y, 权重: 0 });
          }
        }
      }
    });

    candidatePoints.forEach((point) => {
      let coverage = 0;
      candidates.forEach((monster) => {
        if (Math.abs(monster.x - point.x) <= blastRange && Math.abs(monster.y - point.y) <= blastRange)
          coverage++;
      });
      point.权重 = coverage;
    });

    const sortedPoints = Array.from(candidatePoints.values()).sort((left, right) => right.权重 - left.权重);
    for (let index = 0; index < Math.min(meteorCount, sortedPoints.length); index++) {
      targetsToBomb.push(sortedPoints[index]);
    }
  }

  if (targetsToBomb.length === 0) {
    call(ports.effects.notify, ['没有合适的位置召唤陨石！', '错误']);
    return false;
  }

  targetsToBomb.forEach((target, index) => {
    ports.effects.setTimeout(() => {
      const bomb = ports.types.createBomb({ 强化: true });
      bomb.x = target.x;
      bomb.y = target.y;
      bomb.能否拾起 = false;
      bomb.自定义数据.set('爆炸范围', blastRange);
      bomb.自定义数据.set('伤害', 17);
      bomb.触发爆炸();
    }, index * 120);
  });

  settleWeaponUse(
    item,
    () => ports.effects.getDestroyItem(actor),
    undefined,
    actor,
    weaponSettlementOptions(ports.scope, item, { check: () => ports.scope?.check() }),
  );
  call(ports.effects.refreshEquipment, []);
  call(ports.effects.notify, ['陨石从天而降！', '成功']);
  return true;
}
