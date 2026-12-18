function assertActor(actor, ports) {
  if (!actor || typeof ports?.assertActor !== 'function')
    throw new TypeError('Spring water use requires an explicit actor');
  ports.assertActor(actor);
}

/** Preserve the native reset order, then finish healing if rebuilding replaced its first writes. */
export function useSpringWater(actor, item, ports) {
  assertActor(actor, ports);
  ports.effects.check?.();
  if (item.自定义数据.get('已使用')) {
    ports.effects.notify(actor, '泉水已经干涸了。', '信息');
    return false;
  }

  const maximumHealth = 100 + (actor.attributes.最大生命值加成 || 0);
  const maximumEnergy = ports.settings.getInitialEnergy(actor) || 100;
  ports.effects.check?.();

  if (ports.effects.commitResource !== undefined) {
    if (ports.effects.commitResource(actor, '当前生命值', maximumHealth) !== true) return false;
    if (ports.effects.commitResource(actor, '当前能量值', maximumEnergy) !== true) return false;
  } else {
    actor.attributes.当前生命值 = maximumHealth;
    actor.attributes.当前能量值 = maximumEnergy;
  }
  ports.effects.check?.();

  if (ports.effects.consume !== undefined) {
    if (ports.effects.consume(actor, item) !== true) return false;
  } else item.自定义数据.set('已使用', true);
  ports.effects.check?.();
  if (ports.effects.clearPermanentBuffs !== undefined) {
    if (ports.effects.clearPermanentBuffs(actor) !== true) return false;
  } else actor.permanentBuffs = { 已获得效果: new Set() };
  ports.effects.check?.();
  const attributesBeforeRebuild = actor.attributes;
  ports.effects.applyPermanentBuffs(actor);
  ports.effects.check?.();

  // Native applyPermanentBuffs replaces the attributes root with initial attributes.
  // Its old-root writes above are intentional, but must not erase the promised recovery.
  if (actor.attributes !== attributesBeforeRebuild) {
    const rebuiltMaximumHealth = 100 + (actor.attributes.最大生命值加成 || 0);
    if (ports.effects.commitResource !== undefined) {
      if (ports.effects.commitResource(actor, '当前生命值', rebuiltMaximumHealth) !== true) return false;
      if (ports.effects.commitResource(actor, '当前能量值', maximumEnergy) !== true) return false;
    } else {
      actor.attributes.当前生命值 = rebuiltMaximumHealth;
      actor.attributes.当前能量值 = maximumEnergy;
    }
    ports.effects.check?.();
  }

  item.效果描述 = '泉水已经干涸了。';
  ports.effects.check?.();
  ports.effects.notify(actor, '你感到一股清流涌遍全身，焕然一新！', '成功');
  ports.effects.render(actor);
  return true;
}
