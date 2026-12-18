/** Runtime-free profession effects.  The application layer owns actor identity and capabilities. */

function requireActor(actor, ports) {
  if (actor == null || typeof ports?.assertActor !== 'function') {
    throw new TypeError('Profession effects require an explicit actor');
  }
  ports.assertActor(actor);
}

function createProfessionData(actor, ports) {
  return {
    战士: {
      攻击加成: 2,
      初始物品: ports.createItem(actor, 'steelSword', { 不可破坏: true }),
    },
    法师: {
      初始能量加成: 20,
      初始物品: ports.createItem(actor, 'oakStaff', { 不可破坏: true }),
    },
    忍者: {
      移动步数: 2,
      初始物品: ports.createItem(actor, 'poisonDagger', { 不可破坏: true }),
    },
    游侠: {
      初始物品: ports.createItem(actor, 'piercingArrow', { 不可破坏: true }),
      额外效果: () => (actor.initialAttributes.透视 = true),
    },
    甲兵: {
      防御加成: 2,
      初始物品: ports.createItem(actor, 'steelPlate', { 不可破坏: true }),
    },
    死灵: {
      初始物品: ports.createItem(actor, 'necromancerStaff', { 不可破坏: true }),
    },
  };
}

/** Preserve constructor order, attribute updates, collection failure semantics and final copy order. */
export function applyProfession(actor, profession, giveItems = true, ports) {
  requireActor(actor, ports);
  if (!profession) return;

  const professionData = createProfessionData(actor, ports);
  const selected = professionData[profession];
  if (!selected) return;

  if (selected.攻击加成)
    actor.initialAttributes.攻击加成 = (actor.initialAttributes.攻击加成 || 0) + selected.攻击加成;
  if (selected.防御加成)
    actor.initialAttributes.防御加成 = (actor.initialAttributes.防御加成 || 0) + selected.防御加成;
  if (selected.移动步数)
    actor.initialAttributes.移动步数 = (actor.initialAttributes.移动步数 || 1) + selected.移动步数 - 1;
  if (selected.初始能量加成)
    actor.initialAttributes.初始能量加成 =
      (actor.initialAttributes.初始能量加成 || 0) + selected.初始能量加成;

  if (giveItems && selected.初始物品) ports.inventory.collect(actor, selected.初始物品, true);
  if (typeof selected.额外效果 === 'function') selected.额外效果();

  actor.attributes = { ...actor.initialAttributes };
}

/** A new run retains its already-built profession attributes but replaces its discarded item.
 * The same six native constructors and selected collection are used; no extra effect is replayed.
 */
export function grantProfessionStartingItem(actor, profession, ports) {
  requireActor(actor, ports);
  if (!profession) return;
  const selected = createProfessionData(actor, ports)[profession];
  if (!selected?.初始物品) return;
  return ports.inventory.collect(actor, selected.初始物品, true);
}
