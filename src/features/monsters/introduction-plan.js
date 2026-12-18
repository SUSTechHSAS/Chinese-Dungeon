export function createMonsterIntroductionPlan(ports) {
  ports.world.monsterIntroductionPlan.clear();
  const monsterPool = ports.createMonsterPool();
  const ordinaryMonsters = [
    ...new Map(monsterPool.普通房间.map((monster) => [monster.类.name, monster])).values(),
  ];
  if (ports.game.mode === '地图编辑器' || ports.game.mode === '编辑器游玩' || ports.game.isCustomLevel) {
    ports.world.monsterIntroductionPlan.set(0, ordinaryMonsters);
    return;
  }

  const fixedIntroductions = {
    0: ['怪物', '盔甲怪物'],
    1: ['仙人掌怪物', '冰冻怪物', '蜘蛛怪物'],
    2: ['敏捷怪物', '仙人掌怪物', '吸血鬼'],
    3: ['炸弹怪物', '萨满怪物', '恐惧怪物'],
    4: ['剧毒云雾怪物', '反弹怪物', '吸能怪物'],
  };

  const assigned = new Set();
  for (let floor = 0; floor <= 4; floor++) {
    ports.world.monsterIntroductionPlan.set(floor, []);
    if (fixedIntroductions[floor]) {
      fixedIntroductions[floor].forEach((name) => {
        const definition = ordinaryMonsters.find((monster) => monster.类.name === name);
        if (definition) {
          ports.world.monsterIntroductionPlan.get(floor).push(definition);
          assigned.add(name);
        }
      });
    }
  }

  const unassigned = ordinaryMonsters.filter((monster) => !assigned.has(monster.类.name));
  for (let index = unassigned.length - 1; index > 0; index--) {
    const selectedIndex = Math.floor(ports.getRandom() * (index + 1));
    [unassigned[index], unassigned[selectedIndex]] = [unassigned[selectedIndex], unassigned[index]];
  }

  const availableFloors = [];
  for (let floor = 5; floor < 15; floor++) {
    if (floor % 5 !== 0) availableFloors.push(floor);
  }
  if (unassigned.length === 0 || availableFloors.length === 0) return;

  let floorIndex = 0;
  unassigned.forEach((monster) => {
    const floor = availableFloors[floorIndex];
    if (!ports.world.monsterIntroductionPlan.has(floor)) ports.world.monsterIntroductionPlan.set(floor, []);
    ports.world.monsterIntroductionPlan.get(floor).push(monster);
    floorIndex = (floorIndex + 1) % availableFloors.length;
  });
}
