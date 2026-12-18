export function restoreActiveMonsters(ports, records) {
  const monsters = [];
  records.forEach((record) => {
    const monster = ports.effects.getRestoreMonster().call(void 0, record, new Map(), new Map());
    if (monster) {
      monsters.push(monster);
      if (ports.world.地牢[monster.y]?.[monster.x]) {
        ports.world.地牢[monster.y][monster.x].关联怪物 = monster;
      }
    }
  });
  ports.world.所有怪物 = monsters;
}
