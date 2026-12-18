import { shuffleInPlace } from '../../core/shuffle.js';
export function populateFinalBossSupplies(ports) {
  const pool = [
    Reflect.construct(ports.constructors.bloodAxe, [{ 强化: true }]),
    Reflect.construct(ports.constructors.masterEnchantmentScroll, [{ 品质: 5 }]),
    Reflect.construct(ports.constructors.mithrilArmor, [{ 强化: true }]),
    Reflect.construct(ports.constructors.gravityHammer, [{ 强化: true }]),
    Reflect.construct(ports.constructors.meteorStaff, [{ 强化: true }]),
    Reflect.construct(ports.constructors.chargedWand, [{ 强化: true }]),
    Reflect.construct(ports.constructors.guardianArmor, [{ 强化: true }]),
    Reflect.construct(ports.constructors.whetstone, [{ 数据: { 耐久: 10, 原耐久: 10 } }]),
    Reflect.construct(ports.constructors.energyPotion, [{ 数量: 5, 强化: true }]),
    Reflect.construct(ports.constructors.healingPotion, [{ 数量: 8, 强化: true }]),
    Reflect.construct(ports.constructors.firstAidBandage, [{ 数量: 5, 强化: true }]),
    Reflect.construct(ports.constructors.turtlePotion, [{ 数量: 3, 强化: true }]),
    Reflect.construct(ports.constructors.berserkPotion, [{ 数量: 3, 强化: true }]),
    Reflect.construct(ports.constructors.timeScroll, [{ 强化: true }]),
    Reflect.construct(ports.constructors.stealthBoots, [{ 强化: true }]),
    Reflect.construct(ports.constructors.gold, [{ 数量: 64 }]),
  ];
  shuffleInPlace(pool, () => ports.random());
  const supplyRooms = [ports.world.房间列表[0], ports.world.房间列表[1], ports.world.房间列表[2]];

  for (let index = 0; index < 8; index++) {
    if (pool.length === 0) break;
    const room = supplyRooms[Math.floor(ports.random() * supplyRooms.length)];
    const item = pool.pop();
    Reflect.apply(ports.placement.placeItemInRoom, undefined, [
      item,
      room,
      ports.cellTypes.item,
      false,
      true,
    ]);
  }

  const portal = Reflect.construct(ports.constructors.portal, [
    { 数据: { 是否随机: false, 目标X: 50, 目标Y: 77 } },
  ]);
  const portalRoom = supplyRooms[Math.floor(ports.random() * 3)];
  Reflect.apply(ports.placement.placeItemInRoom, undefined, [portal, portalRoom]);
}

export function placeRoyalGuard(ports) {
  const guard = Reflect.construct(ports.constructors.royalGuard, [
    {
      强化: true,
      基础生命值: 200,
      独立: true,
      掉落物: null,
      残血逃跑: false,
    },
  ]);
  Reflect.apply(ports.placement.placeMonsterInCell, undefined, [guard, 50, 80]);
  guard.状态 = ports.monsterStates.sleeping;
  ports.attachGuardDeathPortal(guard);
}

export function placeThroneGuardian(ports) {
  const throneGuardian = Reflect.construct(ports.constructors.throneGuardian, [{}]);
  Reflect.apply(ports.placement.placeMonsterInCell, undefined, [throneGuardian, 85, 50]);
  throneGuardian.状态 = ports.monsterStates.sleeping;
}
