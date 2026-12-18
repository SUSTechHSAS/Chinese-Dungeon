function assertActor(actor, ports) {
  if (!actor || actor !== ports.actor) throw new TypeError('Spider actor does not match ports');
}

function invoke(selector, actor, args) {
  return Reflect.apply(selector(actor), undefined, args);
}

function createWeb(actor, spider, ports) {
  const Web = ports.types.getWeb(actor);
  return new Web({ 强化: spider.强化 });
}

export function moveSpider(actor, spider, ports, moveBase) {
  assertActor(actor, ports);
  const oldX = spider.x;
  const oldY = spider.y;
  moveBase();

  if ((spider.x !== oldX || spider.y !== oldY) && invoke(ports.effects.getRandom, actor, []) < 0.5) {
    const web = createWeb(actor, spider, ports);
    const placeItem = ports.effects.getPlaceItem(actor);
    Reflect.apply(placeItem, undefined, [web, oldX, oldY]);
  }
}

export function attackSpider(actor, spider, ports, attackBase) {
  assertActor(actor, ports);
  if (spider.喷吐冷却剩余 > 0) spider.喷吐冷却剩余--;

  // Several players: the spider spits at the player it is after. Without the capability, the actor.
  const body = typeof ports.target?.body === 'function' ? ports.target.body(actor, spider) : actor;
  if (!body) return attackBase();
  const playerDistance = Math.abs(spider.x - body.position.x) + Math.abs(spider.y - body.position.y);
  if (playerDistance > 1 && playerDistance <= 5 && spider.喷吐冷却剩余 <= 0) {
    const checkLineOfSight = ports.effects.getLineOfSight(actor);
    if (Reflect.apply(checkLineOfSight, undefined, [spider.x, spider.y, body.position.x, body.position.y])) {
      const web = createWeb(actor, spider, ports);
      const placeItem = ports.effects.getPlaceItem(actor);
      Reflect.apply(placeItem, undefined, [web, body.position.x, body.position.y]);

      if (body === actor) {
        const addLog = ports.effects.getLog(actor);
        Reflect.apply(addLog, undefined, [`${spider.类型} 向你喷吐了蛛网！`, '警告']);
      }

      const showCellEffects = ports.effects.getCellEffects(actor);
      const getStraightPath = ports.effects.getStraightPath(actor);
      const path = Reflect.apply(getStraightPath, undefined, [
        spider.x,
        spider.y,
        body.position.x,
        body.position.y,
      ]);
      Reflect.apply(showCellEffects, undefined, [path, 'FFFFFF']);

      spider.喷吐冷却剩余 = spider.喷吐冷却;
      return true;
    }
  }

  return attackBase();
}
