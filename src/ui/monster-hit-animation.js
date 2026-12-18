const hitTickets = new WeakMap();

export function triggerMonsterHitAnimation(ports, monster) {
  const ticket = { target: monster };
  hitTickets.set(monster, ticket);
  monster.受击动画 = true;
  ports.getDraw().call(void 0);
  ports.getSetTimeout().call(
    void 0,
    () => {
      const target = ticket.target;
      if (hitTickets.get(target) !== ticket) return;
      hitTickets.delete(target);
      target.受击动画 = false;
      if (ports.isCurrent?.(target) === false) return;
      ports.getDraw().call(void 0);
    },
    200,
  );
}

/** A proven unchanged display record may finish its original hit cue without extending it. */
export function carryMonsterHitAnimation(previous, next) {
  const ticket = hitTickets.get(previous);
  if (!ticket || previous.受击动画 !== true) return false;
  hitTickets.delete(previous);
  ticket.target = next;
  next.受击动画 = true;
  hitTickets.set(next, ticket);
  return true;
}
