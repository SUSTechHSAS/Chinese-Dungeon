function placeItemInRoom(ports, getRoom, type, configuration, roomOrName) {
  const place = ports.placement.placeItemInRoom;
  const Constructor = ports.constructors[type];
  const item = Reflect.construct(Constructor, [configuration]);
  const room = typeof roomOrName === 'string' ? getRoom(roomOrName) : roomOrName;
  return Reflect.apply(place, undefined, [item, room]);
}

function placeMonsterInRoom(ports, getRoom, type, configuration, roomOrName) {
  const place = ports.placement.placeMonsterInRoom;
  const Constructor = ports.constructors[type];
  const monster = Reflect.construct(Constructor, [configuration]);
  const room = typeof roomOrName === 'string' ? getRoom(roomOrName) : roomOrName;
  return Reflect.apply(place, undefined, [monster, room]);
}

function placeItemInCell(ports, type, configuration, x, y) {
  const place = ports.placement.placeItemInCell;
  const Constructor = ports.constructors[type];
  const item = Reflect.construct(Constructor, [configuration]);
  return Reflect.apply(place, undefined, [item, x, y]);
}

export function generateWizardRuneCircleGroup(ports, room, quantity = 1) {
  for (let i = 0; i < quantity; i++) {
    const size = 2 + Math.floor(ports.random() * 2);
    const effects = ['狂暴', '神龟', '缓慢', '中毒'];
    const initialEffect = effects[Math.floor(ports.random() * effects.length)];
    const initialCycles = Math.floor(ports.random() * 10);

    let placed = false;
    for (let attempt = 0; attempt < 20; attempt++) {
      const startX = room.x + Math.floor(ports.random() * (room.w - size));
      const startY = room.y + Math.floor(ports.random() * (room.h - size));
      let available = true;
      for (let y = startY; y < startY + size; y++) {
        for (let x = startX; x < startX + size; x++) {
          if (!Reflect.apply(ports.placement.isPositionAvailable, undefined, [x, y, false])) {
            available = false;
            break;
          }
        }
        if (!available) break;
      }

      if (available) {
        for (let y = startY; y < startY + size; y++) {
          for (let x = startX; x < startX + size; x++) {
            const place = ports.placement.placeItemInCell;
            const RuneCircle = ports.constructors.runeCircle;
            const circle = Reflect.construct(RuneCircle, [
              { 效果类型: initialEffect, 周期: 10, 剩余周期: initialCycles },
            ]);
            Reflect.apply(place, undefined, [circle, x, y]);
          }
        }
        placed = true;
        break;
      }
    }
  }
}

export function populateWizardLibraryHallAndFire(ports, getRoom) {
  for (let i = 0; i < 3; i++) placeItemInRoom(ports, getRoom, 'shelf', {}, '中央大厅');
  for (let i = 0; i < 3; i++)
    placeMonsterInRoom(ports, getRoom, 'disguisedMonster', { 伪装成: '书架' }, '中央大厅');
  for (let i = 0; i < 4; i++) placeItemInRoom(ports, getRoom, 'merchant', {}, '中央大厅');

  const fireRoom = getRoom('火焰之径');
  for (let i = 0; i < 15; i++) placeItemInRoom(ports, getRoom, 'fire', { 倒计时: 99999 }, fireRoom);
  for (let i = 0; i < 3; i++) placeMonsterInRoom(ports, getRoom, 'bombMonster', { 强化: true }, fireRoom);
  placeItemInRoom(
    ports,
    getRoom,
    'magicCrystal',
    { 水晶ID: '火焰', 颜色索引: 4, 管辖房间: ['火焰之径', '火焰宝库'] },
    '火焰宝库',
  );
}

export function populateWizardLibraryIceWing(ports, getRoom) {
  const iceRoom = getRoom('冰霜书库');
  for (let i = 0; i < 4; i++) placeMonsterInRoom(ports, getRoom, 'frozenMonster', { 强化: true }, iceRoom);
  for (let i = 0; i < 3; i++) placeMonsterInRoom(ports, getRoom, 'thiefMonster', { 强化: true }, iceRoom);
  placeItemInRoom(
    ports,
    getRoom,
    'magicCrystal',
    { 水晶ID: '冰霜', 颜色索引: 1, 管辖房间: ['冰霜书库', '冰霜宝库'] },
    '冰霜宝库',
  );
}

export function populateWizardLibraryArcaneWing(ports, getRoom) {
  const arcaneRoom = getRoom('奥术回廊');
  placeMonsterInRoom(ports, getRoom, 'teleportMonster', { 强化: true }, arcaneRoom);
  for (let i = 0; i < 3; i++)
    placeMonsterInRoom(ports, getRoom, 'summonerMonster', { 强化: true }, arcaneRoom);
  placeItemInRoom(
    ports,
    getRoom,
    'magicCrystal',
    { 水晶ID: '奥术', 颜色索引: 3, 管辖房间: ['奥术回廊', '奥术宝库'] },
    '奥术宝库',
  );
}

export function populateWizardLibraryPoisonWing(ports, getRoom) {
  const poisonRoom = getRoom('剧毒档案室');
  for (let i = 0; i < 8; i++) placeItemInRoom(ports, getRoom, 'poison', { 倒计时: 99999 }, poisonRoom);
  for (let i = 0; i < 5; i++)
    placeMonsterInRoom(ports, getRoom, 'corrosionMonster', { 强化: true }, poisonRoom);
  placeMonsterInRoom(ports, getRoom, 'poisonCloudMonster', { 强化: true }, poisonRoom);
  placeItemInRoom(
    ports,
    getRoom,
    'magicCrystal',
    { 水晶ID: '剧毒', 颜色索引: 0, 管辖房间: ['剧毒档案室', '剧毒宝库'] },
    '剧毒宝库',
  );
}

export function populateWizardLibraryBossRoom(ports, getRoom) {
  const finalRoom = getRoom('最终秘室');
  Reflect.apply(ports.specialLevels.generateRuneCircles, undefined, [finalRoom, 3]);
  const place = ports.placement.placeMonsterInRoom;
  const Archmage = ports.constructors.archmage;
  Reflect.apply(place, undefined, [Reflect.construct(Archmage, [{ 强化: true }]), finalRoom]);
}
