function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function resolveTarget(actor, monster, ports) {
  return typeof ports.targeting?.resolve === 'function'
    ? ports.targeting.resolve(actor, monster)
    : {
        actor,
        position: actor.position,
        pets: actor.activePets,
      };
}

function addStatus(actor, definition, target, ports) {
  const Status = ports.effects.getStatusType(actor);
  return new Status(
    definition.type,
    definition.color,
    definition.icon,
    definition.duration,
    definition.remainingTurns ?? null,
    definition.source ?? null,
    target ?? null,
    definition.strength ?? 1,
  );
}

export function updateReflectMonsterDamage(monster, amount) {
  if (!monster.强化) monster.当前反弹伤害 = Math.max(monster.当前反弹伤害, Math.floor(amount));
  else monster.当前反弹伤害 += Math.floor(Math.abs(amount));
}

export function reactReflectMonsterAttack(actor, monster, ports, attackBase) {
  const target = monster.目标;
  const body =
    typeof ports.targeting?.resolveBody === 'function'
      ? ports.targeting.resolveBody(actor, monster)
      : resolveTarget(actor, monster, ports)?.actor;
  const victim = body && target?.x === body.position.x && target?.y === body.position.y ? body : null;
  const targetCurrent = victim && ports.targeting?.captureActor?.(victim);
  const success = attackBase();
  if (!success || !victim || targetCurrent?.() === false) return success;

  const status = ports.world.monsterStatuses.get(monster);
  const negative = new Set(['中毒', '火焰', '缓慢', '腐蚀', '眩晕', '恐惧', '牵制', '魅惑']);
  if (!status || !negative.has(status.类型)) return success;
  const converted = status.类型 === '魅惑' || status.类型 === '恐惧';
  if (converted) {
    addStatus(
      victim,
      {
        type: '中毒',
        color: ports.data.poisonColor,
        icon: '☠️',
        duration: 3,
        strength: 2,
      },
      null,
      ports,
    );
    invoke(ports.effects.getLog, victim, [
      `${monster.类型} 将 ${status.类型} 效果转化为毒素传递给了你！`,
      '错误',
    ]);
  } else {
    addStatus(
      victim,
      {
        type: status.类型,
        color: status.颜色,
        icon: status.图标,
        duration: status.持续时间,
        strength: status.强度,
      },
      null,
      ports,
    );
    invoke(ports.effects.getLog, victim, [`${monster.类型} 将 ${status.类型} 效果传递给了你！`, '错误']);
  }
  Reflect.apply(status.移除状态, status, []);
  return success;
}

export function damageCactusMonster(actor, monster, amount, source, ports, damageBase) {
  const resolveBodySource = ports.targeting?.resolveBodySource;
  const victim =
    typeof resolveBodySource === 'function'
      ? resolveBodySource(actor, source)
      : source === '玩家'
        ? actor
        : null;
  if (victim) invoke(ports.effects.getDamageActor, victim, [monster.攻击力, monster, victim]);
  damageBase(amount, source);
}

export function releasePoisonCloud(actor, monster, ports) {
  invoke(ports.effects.getLog, actor, [`${monster.类型} 死亡时释放了剧毒云雾！`, '警告']);
  const owners =
    ports.targeting?.listAreaTargets?.(actor, monster) ??
    [resolveTarget(actor, monster, ports)].filter(Boolean);
  // Resolve ownership once for this release, not again for every cloud cell. Keep the
  // presence checks live: damaging a pet can retire it or its owner during this loop.
  const range = monster.毒云范围;
  const bodies = new Map();
  const pets = new Map();
  const seenPets = new Set();
  for (const entry of owners) {
    if (!entry.actor || entry.current?.() === false) continue;
    const { position } = entry;
    if (
      position?.x >= monster.x - range &&
      position?.x <= monster.x + range &&
      position?.y >= monster.y - range &&
      position?.y <= monster.y + range
    ) {
      const key = position.y * ports.world.dungeonSize + position.x;
      const atCell = bodies.get(key);
      if (atCell) atCell.push(entry);
      else bodies.set(key, [entry]);
    }
    for (const pet of [...(entry.pets ?? []), ...(ports.effects.getActiveEquipment?.(entry.actor) ?? [])]) {
      if (!pet || seenPets.has(pet) || !(pet instanceof ports.types.pet) || pet.自定义数据.get('休眠中'))
        continue;
      seenPets.add(pet);
      if (
        pet.x < monster.x - range ||
        pet.x > monster.x + range ||
        pet.y < monster.y - range ||
        pet.y > monster.y + range
      )
        continue;
      const key = pet.y * ports.world.dungeonSize + pet.x;
      const atCell = pets.get(key);
      if (atCell) atCell.push({ pet, entry });
      else pets.set(key, [{ pet, entry }]);
    }
  }
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (x < 0 || x >= ports.world.dungeonSize || y < 0 || y >= ports.world.dungeonSize) continue;
      const cell = ports.world.dungeon[y][x];
      if (cell.背景类型 === ports.data.cellTypes.墙壁 || cell.背景类型 === ports.data.cellTypes.上锁的门)
        continue;

      const other = cell.关联怪物;
      if (other && other !== monster && ports.world.monsterStatuses.get(other)?.类型 !== '魅惑') {
        addStatus(
          actor,
          {
            type: '中毒',
            color: '#008000',
            icon: '☠️',
            duration: monster.毒云持续,
            strength: monster.毒云强度,
          },
          other,
          ports,
        );
        invoke(ports.effects.getLog, actor, [`${other.类型} 吸入了剧毒云雾！`, '信息']);
      }
      const key = y * ports.world.dungeonSize + x;
      for (const entry of bodies.get(key) ?? []) {
        if (
          entry.position?.x !== x ||
          entry.position?.y !== y ||
          entry.current?.() === false ||
          ports.targeting?.isBodyCurrent?.(entry.actor) === false
        )
          continue;
        addStatus(
          entry.actor,
          {
            type: '中毒',
            color: '#008000',
            icon: '☠️',
            duration: monster.毒云持续,
            strength: monster.毒云强度,
          },
          null,
          ports,
        );
        invoke(ports.effects.getLog, entry.actor, ['你吸入了剧毒云雾！', '错误']);
      }
      for (const { pet, entry } of pets.get(key) ?? []) {
        if (
          pet.x === x &&
          pet.y === y &&
          entry.current?.() !== false &&
          !pet.自定义数据.get('休眠中') &&
          pet.自定义数据.get('当前生命值') > 0 &&
          (ports.targeting?.isPetCurrent?.(entry.actor, pet) ?? true)
        ) {
          Reflect.apply(ports.effects.getDamagePet(entry.actor, pet), pet, [monster.毒云强度]);
          invoke(ports.effects.getLog, entry.actor, [`${pet.名称} 吸入了剧毒云雾！`, '错误']);
        }
      }
      invoke(ports.effects.getCellEffect, actor, [[{ x, y }], '90EE90', 150]);
    }
  }
}

export function attackFreezingMonster(actor, monster, ports, attackBase) {
  const target = resolveTarget(actor, monster, ports);
  const attacked = monster.目标;
  const petTarget = attacked instanceof ports.types.pet;
  const targetCurrent =
    target &&
    (petTarget
      ? ports.targeting?.capturePet?.(target.actor, attacked)
      : ports.targeting?.captureActor?.(target.actor));
  const success = attackBase();
  if (!success) return;
  if (ports.world.monsterStatuses.get(monster)?.类型 === '魅惑') {
    addStatus(
      actor,
      { type: '冻结', color: '#2196F3', icon: '冻', duration: 3 },
      monster.魅惑目标怪物,
      ports,
    );
  } else if (petTarget) {
    if (!target || targetCurrent?.() === false) return;
    addStatus(target.actor, { type: '冻结', color: '#2196F3', icon: '冰', duration: 3 }, attacked, ports);
  } else if (target && attacked === target.position) {
    if (targetCurrent?.() === false) return;
    const equipment = ports.effects.getActiveEquipment(target.actor);
    if (equipment.filter((item) => item != null).some((item) => item.名称 === '冰盾')) return;
    if (ports.effects.getProtection(target.actor, target.position)) return false;
    addStatus(
      target.actor,
      { type: '冻结', color: '#2196F3', icon: ports.data.freezeIcon, duration: 3, remainingTurns: 3 },
      null,
      ports,
    );
  }
}

export function isFreezingMonsterPositionValid(monster, x, y, ports, basePositionValid = monster.位置合法) {
  if (!Reflect.apply(basePositionValid, monster, [x, y])) return false;
  const cell = ports.world.dungeon[y][x];
  if (cell.类型 === ports.data.cellTypes.物品 && cell.关联物品 instanceof ports.types.fireItem) return false;
  return true;
}

export function receiveFreezingMonsterEffect(monster, status, ports) {
  if (status.类型 === '冻结') {
    Reflect.apply(status.移除状态, status, []);
    return false;
  }
  if (status.类型 === '火焰') {
    monster.恢复背景类型();
    ports.world.monsters = ports.world.monsters.filter((entry) => entry !== monster);
    const replacement = new ports.types.monster({
      x: monster.x,
      y: monster.y,
      当前生命值: monster.当前生命值,
      基础生命值: monster.生命值,
    });
    invoke(ports.effects.getPlaceMonster, ports.actor, [replacement, monster.x, monster.y]);
    // The selector is (actor, monster) => monster.绘制血条, called on the replacement (v1535: 新怪物.绘制血条()).
    if (ports.effects.getHealthBar)
      Reflect.apply(ports.effects.getHealthBar(ports.actor, replacement), replacement, []);
  }
  return true;
}
