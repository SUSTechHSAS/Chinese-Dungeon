import { clearMonsterEffects } from './roster.js';

function rewardMonsterKill(actor, monster, hit, { world, settings, effects }) {
  if (hit.fromPlayer || hit.fromPet || hit.creditActor) {
    // The saved/HUD kill counter belongs to the world, unlike the energy reward, which goes to
    // whoever struck (another player's body when several players share the world).
    world.killCount++;
    const striker = hit.creditActor ?? hit.attacker ?? actor;
    striker.attributes.当前能量值 = Math.min(
      100,
      striker.attributes.当前能量值 + (1.5 / settings.initialEnergy) * 100,
    );
    const hint = effects.getKillHint(actor);
    Reflect.apply(effects.getUpdateKillHint(actor, hint), hint, [{ 内容: `已击杀怪物：${world.killCount}` }]);
    if (hit.fromPet && hit.pet) {
      const experience = Math.floor(monster.基础生命值 / 10);
      Reflect.apply(effects.getGainPetExperience(actor, hit.pet), hit.pet, [experience]);
    }
  }
}

function queueResurrection(actor, monster, { world, types, effects }) {
  if (!(monster instanceof types.resurrector) && !(monster instanceof types.doll)) {
    for (const other of world.monsters) {
      if (other instanceof types.resurrector) {
        Reflect.apply(effects.getQueueResurrection(actor, other), other, [
          {
            类名: monster.constructor.name,
            冷却: 5,
            配置: { 强化: monster.强化, 永久增益: monster.永久增益 },
          },
        ]);
      }
    }
  }
}

function stainDeathTerrain(actor, monster, { world, data, effects }) {
  const environment = world.dungeon[monster.y]?.[monster.x]?.环境;
  if (environment === data.environments.冰 || environment === data.environments.血冰) {
    for (const [dx, dy] of [
      [0, 0],
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ]) {
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (x >= 0 && x < world.size && y >= 0 && y < world.size) {
        if (world.dungeon[y][x].环境 === data.environments.冰)
          world.dungeon[y][x].环境 = data.environments.血冰;
      }
    }
  }
  if (environment === data.environments.水) {
    for (const [dx, dy] of [[0, 0]]) {
      const x = monster.x + dx;
      const y = monster.y + dy;
      if (x >= 0 && x < world.size && y >= 0 && y < world.size) {
        const cell = world.dungeon[y][x];
        if (cell.环境 === data.environments.水) {
          cell.环境 = data.environments.血水;
          effects.getCellEffect(actor).call(void 0, [{ x, y }], '800000', 0);
        }
      }
    }
  }
  return environment;
}

function leaveDeathBomb(actor, monster, { effects }) {
  if (monster.永久增益.some((buff) => buff.类型 === '自爆')) {
    const damage = Math.ceil(effects.getMaxHealth(actor, monster) / 2);
    const bomb = new (effects.getBombType(actor))({
      倒计时: 1,
      爆炸时间: 1,
      伤害: damage,
      来源: '怪物',
      爆炸范围: 3,
      能否拾起: false,
      颜色索引: 4,
    });
    if (effects.getPlaceItem(actor).call(void 0, bomb, monster.x, monster.y)) {
      Reflect.apply(effects.getUseBomb(actor, bomb), bomb, [false, monster.x, monster.y]);
      effects.getLog(actor).call(void 0, `${monster.类型} 死亡时留下了一颗危险的炸弹！`, '警告');
    }
  }
}

function spawnOrDropMonsterLoot(actor, monster, environment, { world, data, types, settings, effects }) {
  if (
    world.weather.includes('诡魅') &&
    !(monster instanceof types.ghost) &&
    effects.getRandom(actor).call(void 0) < 0.3
  ) {
    const ghost = new (effects.getGhostType(actor))({
      x: monster.x,
      y: monster.y,
      房间ID: monster.房间ID,
      状态: data.monsterStates.活跃,
      强化: monster.强化,
    });
    if (effects.getPlaceMonster(actor).call(void 0, ghost, monster.x, monster.y))
      effects.getLog(actor).call(void 0, `一个${ghost.类型}从 ${monster.类型} 的残骸中浮现！`, '警告');
  } else if (
    monster.掉落物 &&
    effects.getRandom(actor).call(void 0) <=
      effects.getDropRate(actor, monster) * actor.attributes.掉落倍率 &&
    environment !== data.environments.岩浆 &&
    !settings.multiplayer
  ) {
    if (monster.掉落物.自定义数据?.get('耐久'))
      monster.掉落物.自定义数据.set(
        '耐久',
        Math.floor(
          Math.min(
            monster.掉落物.自定义数据.get('耐久'),
            monster.掉落物.自定义数据.get('耐久') *
              actor.attributes.掉落倍率 *
              effects.getRandom(actor).call(void 0) *
              effects.getRandom(actor).call(void 0),
          ),
        ),
      );
    Reflect.apply(effects.getRollLootBuffs(actor, monster), monster, [monster.掉落物]);
    effects.getPlaceItem(actor).call(void 0, monster.掉落物, monster.x, monster.y);
  }
}

function collectAfterMonsterDeath(actor, { world, data, effects }) {
  if (effects.canCollectAfterDeath?.(actor) === false) return;
  const cell = world.dungeon[actor.position.y][actor.position.x];
  if (cell.关联物品 && cell.类型 === data.cellTypes.物品) {
    if (effects.getCollectItem(actor).call(void 0, cell.关联物品)) {
      // v1535 tested and recoloured the 单元格 class here, leaving the emptied cell typed as an item.
      if (cell.类型 === data.cellTypes.物品) cell.类型 = null;
      cell.关联物品 = null;
      cell.颜色索引 = data.colors.length;
    }
  }
}

export function settleMonsterDeath(actor, monster, hit, ports) {
  rewardMonsterKill(actor, monster, hit, ports);
  Reflect.apply(ports.effects.getRestoreBackground(actor, monster), monster, []);
  queueResurrection(actor, monster, ports);
  const environment = stainDeathTerrain(actor, monster, ports);
  ports.world.monsters = ports.world.monsters.filter((entry) => entry !== monster);
  clearMonsterEffects(monster, ports.world.monsterStatuses, ports.world.monsterAnimations);
  leaveDeathBomb(actor, monster, ports);
  const collector = hit.creditActor ?? hit.attacker ?? actor;
  spawnOrDropMonsterLoot(collector, monster, environment, ports);
  collectAfterMonsterDeath(collector, ports);
}
