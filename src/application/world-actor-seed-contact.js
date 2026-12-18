import { getLocalActor } from './actor-directory.js';
import { getNativeSeedPlant } from './world-actor-seed-plants.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';

const mapGet = Map.prototype.get;

function notice(runtime, actor, message) {
  if (actor === getLocalActor(runtime))
    return runtime.rules.notifications.添加日志.call(void 0, message, '警告');
  return runtime.events?.emit?.('actor:notification', { id: actor.id, message, level: '警告' });
}

function contact(runtime, record, bush, monster) {
  record.check();
  const { context, actor } = record;
  const dungeon = context.dungeon,
    x = bush.x,
    y = bush.y,
    row = dungeon[y],
    cell = row?.[x],
    data = bush.自定义数据;
  const damage = mapGet.call(data, '伤害'),
    probability = mapGet.call(data, '减速概率'),
    duration = mapGet.call(data, '减速回合');
  record.check();
  if (
    !Number.isFinite(damage) ||
    damage < 0 ||
    !Number.isFinite(probability) ||
    probability < 0 ||
    probability > 1 ||
    !Number.isSafeInteger(duration) ||
    duration < 0
  ) {
    record.finish();
    return false;
  }

  // The source stays on its captured cell even if native damage kills or moves the target.
  // A replacement world, data map or cell can never receive the old contact's writes.
  const sourceCurrent = () => {
    record.check();
    const current =
      record.plant === bush &&
      context.dungeon === dungeon &&
      dungeon[y] === row &&
      row?.[x] === cell &&
      cell?.关联物品 === bush &&
      bush.x === x &&
      bush.y === y &&
      bush.自定义数据 === data &&
      Object.is(mapGet.call(data, '伤害'), damage) &&
      Object.is(mapGet.call(data, '减速概率'), probability) &&
      Object.is(mapGet.call(data, '减速回合'), duration);
    record.check();
    return current;
  };
  const targetCurrent = () => {
    if (!sourceCurrent()) return false;
    const current =
      monster != null &&
      monster.x === x &&
      monster.y === y &&
      cell.关联怪物 === monster &&
      isWorldWeaponTarget(runtime, monster);
    return sourceCurrent() && current;
  };
  if (!targetCurrent()) return false;
  const name = monster.类型;
  if (!targetCurrent()) return false;

  // The native source label remains unchanged; the execution context carries the planter's
  // actual damage credit independently of that string and the remaining seed inventory.
  context.damage(monster, damage, '荆棘丛');
  if (!sourceCurrent()) return true;
  bush.发挥效果 = true;
  if (!sourceCurrent()) return true;
  notice(runtime, actor, `${name} 踩进了荆棘丛，受到 ${damage} 点伤害！`);
  if (!targetCurrent()) return true;

  const random = runtime.state.game.prng;
  if (!targetCurrent()) return true;
  const draw = Reflect.apply(random, undefined, []);
  if (!targetCurrent() || !(draw < probability)) return true;

  const Status = context.createStatusType();
  if (!targetCurrent()) return true;
  const color = runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.缓慢];
  if (!targetCurrent()) return true;
  new Status('缓慢', color, '慢', duration, null, null, monster, 1);
  if (!targetCurrent()) return true;
  notice(runtime, actor, `${name} 被荆棘缠绕，移动变慢了！`);
  sourceCurrent();
  return true;
}

/** An unknown local bush retains its native adapter. Known sources, including retired records,
 * always return a guarded operation: an old reference never acquires a local damage fallback.
 */
export function getNativeThornContact(runtime, bush, monster) {
  const record = getNativeSeedPlant(runtime, bush);
  if (!record) return runtime.state.network?.联机模式 ? () => false : null;
  const context = record.context;
  return () => {
    if (runtime.state.network?.联机模式 || !context || record.context !== context || !context.current())
      return false;
    return record.run(() => contact(runtime, record, bush, monster), context);
  };
}
