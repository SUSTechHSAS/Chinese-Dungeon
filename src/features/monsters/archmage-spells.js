import { getActiveEquipment } from '../player/equipment-query.js';
import { captureMonsterAreaTargets, isMonsterAreaPetTargetCurrent } from './area-targets.js';

function targetPath(actor, monster, target, ports) {
  return Reflect.apply(ports.effects.getTargetPath(actor, monster), monster, [
    target.position.x,
    target.position.y,
  ]);
}

/** Fireball remains a thrown bomb workflow, with placement owned by the selected actor. */
export function castArchmageFireball(actor, monster, ports) {
  if (monster.技能冷却.火球术 > 0) return false;
  const target = ports.target.resolveSkillTarget(actor, monster);
  if (!target) return false;

  const path = targetPath(actor, monster, target, ports);
  if (!path?.length || path.length > 8 || ports.world.weather?.includes('严寒')) return false;
  const Bomb = ports.types.getBomb(actor);
  const template = new Bomb({ 能否拾起: false, 颜色索引: 4, 来源: '怪物' });
  const { x, y, 新物品: bomb } = ports.effects.placeBombNearActor(actor, template, target.actor) ?? {};
  if (!(bomb instanceof Bomb) || ports.world.dungeon[y]?.[x]?.关联物品 !== bomb) return false;
  if (!Reflect.apply(ports.effects.getBombUse(actor, bomb), bomb, [false, x, y])) return false;
  ports.effects.getPlanCellEffects(actor).call(void 0, path);
  ports.effects.getLog(actor).call(void 0, `${monster.类型} 使用了火球术!`, '信息');
  monster.技能冷却.火球术 = 4;
  return true;
}

function applyFrostCell(actor, monster, area, index, x, y, cell, ports) {
  if (cell.关联怪物 && cell.关联怪物.类型 !== '冰冻怪物' && cell.关联怪物.类型 !== '大魔法师') {
    const StatusEffect = ports.types.getStatusEffect(actor);
    new StatusEffect('冻结', '#2196F3', '冻', 3, null, null, cell.关联怪物);
  }

  if (!area.current()) return;
  for (const victim of index.bodiesAt(x, y)) {
    if (!victim.current()) continue;
    if (
      getActiveEquipment(victim.actor)
        .filter((item) => item != null)
        .some((item) => item.名称 === '冰盾')
    )
      continue;
    ports.effects.getPlayerDamage(actor).call(void 0, monster.攻击力, monster, victim.actor);
    index.invalidate();
    // The frozen player is the one standing in the frost, not necessarily the local one.
    if (victim.current()) {
      const StatusEffect = ports.types.getStatusEffect(victim.actor);
      new StatusEffect('冻结', '#2196F3', ports.world.icons.冰冻怪物, 3, 3);
    }
  }

  for (const candidate of index.petsAt(x, y)) {
    if (!isMonsterAreaPetTargetCurrent(candidate)) continue;
    candidate.pet.受伤(999);
    index.invalidate();
  }
  if (!area.current()) return;

  if (cell.关联物品 instanceof ports.types.getBomb(actor)) {
    if (!cell.关联物品.能否拾起) {
      cell.关联物品.自定义数据.set('倒计时', cell.关联物品.自定义数据.get('爆炸时间'));
      cell.关联物品.能否拾起 = true;
      ports.world.allTimers = ports.world.allTimers.filter((item) => item !== cell.关联物品);
      cell.关联物品.x = null;
      cell.关联物品.y = null;
      ports.effects.getLog(actor).call(void 0, '炸弹已被熄灭！', '信息');
      ports.effects.getRender(actor).call(void 0);
    }
  }

  if (cell.关联物品 instanceof ports.types.getFireItem(actor)) {
    cell.关联物品 = null;
    if (cell.类型 === ports.data.cellTypes.物品) cell.类型 = null;
    cell.颜色索引 = ports.data.colors.length;
  }

  // v1535 read the global 单元格 class here (the loop's cell is out of scope), so the frost flash
  // was also drawn on the archmage's own cell (bugfix audit archmage-frost-own-cell).
  if (cell.关联怪物?.类型 !== '大魔法师') {
    ports.effects.getPlanCellEffects(actor).call(void 0, [{ x, y }], '0000DD');
  }
}

/** Freeze keeps its ordered monster, player, pet, bomb, fire and cell-effect policies. */
export function castArchmageFrost(actor, monster, ports) {
  if (monster.技能冷却.冰冻术 > 0) return false;
  const target = ports.target.resolveSkillTarget(actor, monster);
  if (!target) return false;
  const path = targetPath(actor, monster, target, ports);
  if (!path || path.length > 2) return false;
  // Original frost also reaches dormant pets still physically deployed on this floor.
  const area = captureMonsterAreaTargets(actor, monster, target, ports, { includeDormantPets: true }),
    index = area.index();

  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) {
      if (!area.current()) return true;
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (x >= 0 && x < ports.world.dungeonSize && y >= 0 && y < ports.world.dungeonSize) {
        const cell = ports.world.dungeon[y][x];
        applyFrostCell(actor, monster, area, index, x, y, cell, ports);
      }
    }
  }
  if (!area.current()) return true;
  ports.effects.getLog(actor).call(void 0, `${monster.类型} 使用了冰冻术!`, '信息');
  monster.技能冷却.冰冻术 = 6;
  return true;
}
