import { clearMonsterEffects } from './roster.js';

function releaseCentipedePoison(monster, ports) {
  const poison = ports.effects.createPoison({
    倒计时: 8,
    爆炸时间: 8,
    中毒强度: 2,
    中毒持续: 5,
    来源: '怪物',
  });
  if (
    Reflect.apply(ports.effects.getPlaceItem(), undefined, [
      poison,
      monster.x,
      monster.y,
      ports.data.itemCellType,
      false,
      true,
    ])
  ) {
    ports.world.allTimers.push(poison);
    Reflect.apply(ports.effects.getAddLog(), undefined, [`${monster.类型} 死亡并释放了毒气！`, '警告']);
  }
}

function createSplitHead(source, firstPart, body, ports, inheritReinforcement) {
  const inheritWave = ports.effects.captureChallengeSuccession?.(source, firstPart);
  const configuration = {
    ...firstPart,
    是分裂体: true,
    身体部位: [],
    长度: body.length + 1,
  };
  if (inheritReinforcement) configuration.强化 = source.强化;

  const head = ports.effects.createHead(configuration);
  clearMonsterEffects(firstPart, ports.world.monsterStatuses, ports.world.monsterAnimations);
  ports.world.allMonsters.push(head);
  ports.world.dungeon[head.y][head.x].关联怪物 = head;
  head.身体部位 = body;
  let previous = head;
  head.身体部位.forEach((part) => {
    part.主体 = head;
    part.跟随 = previous;
    previous = part;
  });
  inheritWave?.(head);
  return head;
}

export function splitCentipedeAtDestroyedPart(monster, destroyedPart, ports) {
  const index = monster.身体部位.indexOf(destroyedPart);
  if (index === -1 && ports.types.isCentipedePart(destroyedPart)) return;

  const originalBody = monster.身体部位;
  const front = originalBody.slice(0, index);
  let rear = originalBody.slice(index + 1);
  if (ports.types.isCentipedeHead(destroyedPart)) rear = [...originalBody];

  monster.身体部位 = front;
  monster.长度 = front.length + 1;
  if (rear.length === 0) return;

  const firstPart = rear.shift();
  ports.world.allMonsters = ports.world.allMonsters.filter((entry) => entry !== firstPart);
  createSplitHead(monster, firstPart, rear, ports, false);
}

export function damageCentipedePart(part, damage, ports) {
  if (part.当前生命值 <= 0) return;
  part.当前生命值 -= damage;
  if (ports.settings.chineseMode) Reflect.apply(ports.monster.getHitAnimation(part), part, []);

  if (part.当前生命值 <= 0) {
    if (part.主体 && part.主体.强化) releaseCentipedePoison(part, ports);
    if (part.主体) Reflect.apply(ports.monster.getSplit(part.主体), part.主体, [part]);
    Reflect.apply(ports.monster.getRemoveSelf(part), part, []);
  }
  if (part.主体) Reflect.apply(ports.monster.getDrawHealthBar(part.主体), part.主体, []);
}

export function splitCentipedeAtHalfHealth(monster, ports) {
  const index = Math.floor(monster.身体部位.length / 2);
  if (index < 1) return;

  const firstPart = monster.身体部位[index];
  const front = monster.身体部位.slice(0, index);
  const rear = monster.身体部位.slice(index + 1);
  monster.身体部位 = front;
  monster.长度 = front.length + 1;

  ports.world.allMonsters = ports.world.allMonsters.filter((entry) => entry !== firstPart);
  createSplitHead(monster, firstPart, rear, ports, true);
  Reflect.apply(ports.effects.getShowNotice(), undefined, [`${monster.类型} 在战斗中分裂了！`, '警告']);
}

export function settleCentipedeHeadDamage(monster, originalHealth, ports) {
  if (monster.身体部位.length >= 3) {
    const halfHealth = monster.生命值 / 2;
    if (originalHealth > halfHealth && monster.当前生命值 <= halfHealth) {
      Reflect.apply(ports.monster.getSplitAtHalfHealth(monster), monster, []);
    }
  }

  if (monster.当前生命值 <= 0) {
    if (monster.强化) releaseCentipedePoison(monster, ports);
    Reflect.apply(ports.monster.getRemoveSelf(monster), monster, []);
  }
  Reflect.apply(ports.monster.getDrawHealthBar(monster), monster, []);
}

export function removeCentipedePart(part, overallDeletion, ports) {
  Reflect.apply(ports.monster.getRestoreBackground(part), part, []);
  ports.ui.removeHealthBar(part);
  ports.world.allMonsters = ports.world.allMonsters.filter((entry) => entry !== part);
  clearMonsterEffects(part, ports.world.monsterStatuses, ports.world.monsterAnimations);

  if (part.主体 && part.主体.身体部位 && !overallDeletion) {
    const index = part.主体.身体部位.indexOf(part);
    if (index > -1) part.主体.身体部位.splice(index, 1);
  }
}

export function removeCentipedeHead(monster, ports) {
  Reflect.apply(ports.monster.getSplit(monster), monster, [monster]);
  // Restoring the head cell here would overwrite a dropped item.
  ports.ui.removeHealthBar(monster);
  ports.world.allMonsters = ports.world.allMonsters.filter((entry) => entry !== monster);
  clearMonsterEffects(monster, ports.world.monsterStatuses, ports.world.monsterAnimations);
}
