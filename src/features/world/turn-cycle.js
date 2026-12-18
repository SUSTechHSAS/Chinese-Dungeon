import { advanceRoomChallenges, advanceSurvivalChallengeWaves } from '../challenges/turns.js';
import { prepareTurnResources, settleTurnEnergy } from '../player/actor-resources.js';
import { getActiveEquipment } from '../player/equipment-query.js';

/** Advance one locally scheduled world turn while keeping actor-owned effects explicit. */
export function runWorldTurnCycle(actor, ports) {
  if (ports.network.联机模式) return;
  const localPhysical = ports.localIsObserver !== true;
  if (localPhysical && actor.attributes.允许移动 > 0) return;
  if (ports.world.地牢.length !== ports.world.地牢大小) return;
  ports.prepareOwnedEffects?.();
  ports.invalidateLighting?.('before');

  if (localPhysical) {
    actor.totalTurns++;
    ports.rules.victory.更新胜利条件显示.call(void 0, actor);
  } else {
    // The headless host is an engine context, not a body. One shared turn advances each
    // real player's counters once; it must not spend resources or draw RNG for the host.
    for (const other of ports.otherPlayers?.() ?? []) if (other.attributes.当前生命值 > 0) other.totalTurns++;
  }
  ports.rules.conveyors.处理传送带效果.call(void 0, actor);
  if (localPhysical) ports.rules.combat.更新武器冷却.call(void 0);
  for (const other of ports.otherPlayers?.() ?? []) ports.coolWeaponsOf?.(other);

  if (localPhysical && actor.activePets.length > 0) {
    actor.activePets.forEach((pet) => {
      if (pet.层数 == ports.world.当前层数) pet.执行回合AI();
    });
  }
  for (const other of ports.otherPlayers?.() ?? []) ports.advancePetsOf?.(other, 'ai');
  const turnResources = localPhysical
    ? prepareTurnResources(actor, {
        getInitialEnergy: () => ports.settings.初始能量值,
      })
    : null;
  // Other players in this world (application/world-actors.js) recover on the same turn; a downed
  // one stays at 0 until revived.
  const otherResources = (ports.otherPlayers?.() ?? [])
    .filter((other) => other.attributes.当前生命值 > 0)
    .map((other) => [
      other,
      prepareTurnResources(other, { getInitialEnergy: () => ports.settings.初始能量值 }),
    ]);
  if (!ports.invalidateLighting && ports.world.当前天气效果.includes('深夜'))
    ports.rules.lighting.更新光源地图.call(void 0);
  if (
    localPhysical &&
    !ports.invalidateLighting &&
    ports.world.房间列表.find((item) => item.id == ports.world.房间地图[actor.position.y][actor.position.x])
      ?.类型 === '黑暗房间'
  )
    ports.rules.lighting.更新光源地图.call(void 0);

  if (ports.world.跳过怪物回合剩余次数 > 0) {
    ports.world.跳过怪物回合剩余次数--;
    ports.rules.notifications.添加日志.call(
      void 0,
      `时空扭曲，怪物们停止了行动... (剩余 ${ports.world.跳过怪物回合剩余次数} 回合)`,
      '信息',
    );
  } else {
    ports.rules.monsterTurns.处理怪物回合.call(void 0);
  }
  ports.rules.minimap.绘制小地图.call(void 0);
  ports.world.所有怪物.forEach((monster) => {
    if (ports.shouldTickMonster?.(monster) === false) return;
    monster.绘制血条();
  });
  if (localPhysical)
    actor.activePets.forEach((pet) => {
      const status = actor.petStatuses.get(pet);
      if (status) status.更新状态();
    });
  for (const other of ports.otherPlayers?.() ?? []) ports.advancePetsOf?.(other, 'status');

  if (localPhysical) ports.updateTurnBars(actor);
  ports.rules.weather.处理天气效果.call(void 0, actor);
  ports.rules.indicators.更新物体指示器.call(void 0);
  if (ports.world.当前层数 === 5) {
    const monsterMinimum = 10;
    if (ports.world.所有怪物.length < monsterMinimum) {
      const count = monsterMinimum - ports.world.所有怪物.length;
      const nativeGenerate = ports.generateMazeMonsters;
      if (typeof nativeGenerate === 'function') nativeGenerate(count);
      else ports.rules.specialLevels.生成迷宫怪物.call(void 0, actor, count);
    }
  }
  if (localPhysical)
    settleTurnEnergy(actor, turnResources, {
      getRandom: ports.getRandom,
    });
  for (const [other, resources] of otherResources)
    settleTurnEnergy(other, resources, { getRandom: ports.getRandom });

  if (localPhysical)
    actor.statuses.forEach((status) => {
      status.更新状态();
    });
  // Other players in this world (application/world-actors.js): their statuses run on the same turn.
  for (const other of ports.otherPlayers?.() ?? [])
    other.statuses.forEach((status) => {
      // Recheck for each callback: a prior status can down this body during the
      // same turn. Shared monsters/world timers still advance for living peers.
      if (ports.canTickPlayerStatuses?.(other) === false) return;
      status.更新状态();
    });
  ports.preparePlants?.();
  ports.world.所有计时器.forEach((timer) => {
    if (ports.shouldTickTimer?.(timer) === false) return;
    if (!timer?.更新倒计时) return;
    const torchType = ports.types?.火把;
    if (torchType && timer instanceof torchType) {
      if (ports.advanceTorch) ports.advanceTorch(actor, timer);
      else timer.更新倒计时(actor);
      return;
    }
    const trashCanType = ports.types?.垃圾桶;
    if (trashCanType && timer instanceof trashCanType) timer.更新倒计时(actor);
    else {
      const monsterSpawnerType = ports.types?.刷怪笼;
      if (monsterSpawnerType && timer instanceof monsterSpawnerType) timer.更新倒计时(actor);
      else {
        const runeCircleType = ports.types?.符文圈;
        if (runeCircleType && timer instanceof runeCircleType) timer.更新倒计时(actor);
        else timer.更新倒计时();
      }
    }
  });
  advanceSurvivalChallengeWaves({
    getWorld: () => ports.world,
    isChallengeStone: (item) => item instanceof ports.types.挑战石碑,
    advanceNativeSurvivalRoom: ports.advanceNativeSurvivalRoom,
  });
  if (localPhysical) {
    getActiveEquipment(actor)
      .filter((item) => item != null)
      .forEach((equipment) => {
        if (equipment instanceof ports.types.宠物) equipment.恢复生命值();
      });
    actor.activePets.forEach((pet) => pet.恢复生命值());
  }
  for (const other of ports.otherPlayers?.() ?? []) ports.advancePetsOf?.(other, 'recover');

  ports.rules.canvas.更新界面状态.call(void 0);
  advanceRoomChallenges(ports.getRoomChallengePorts(actor));
  // Weather, moving/burning monsters, status expiry, timers and challenge callbacks are complete.
  ports.invalidateLighting?.('after');
}
