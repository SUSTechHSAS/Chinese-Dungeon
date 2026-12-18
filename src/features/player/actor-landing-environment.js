import { getActiveEquipment } from './equipment-query.js';
import { assertItemOwner } from '../items/ownership.js';

function applyLava(actor, { data, types, effects }) {
  const resistsFire = actor.statuses.some((status) => status.类型 === '抗火');
  const wearsWaterShoes = getActiveEquipment(actor).some((item) => item instanceof types.waterShoes);
  if (resistsFire || wearsWaterShoes) return;
  effects.getDamage(actor).call(void 0, 10, '岩浆');
  // Native damage may finish this body's death before the next callback. Ordinary
  // single-player and custom ports retain the original lethal-hit callback order.
  if (effects.canAddLandingStatus?.(actor) !== false) {
    const StatusEffect = effects.getStatusEffect(actor);
    new StatusEffect('火焰', data.effectColors[data.effectNames.火焰], '火', 3, null, null, null, 3);
  }
  if (effects.canReportEnvironmentContact?.(actor) !== false)
    effects.getLog(actor).call(void 0, '你踩进了灼热的岩浆！', '错误');
}

function soakItem(actor, item, { world, data, types }) {
  if (!item) return false;
  if (
    (item instanceof types.scroll && !actor.activeScrolls.has(item)) ||
    item.材质 === data.materials.木质 ||
    item instanceof types.torch
  ) {
    if (!item.自定义数据.has('静默回合') || item.自定义数据.get('静默回合') <= 0) {
      if (!world.timers.some((timer) => timer.唯一标识 === item.唯一标识) || item instanceof types.torch) {
        item.自定义数据.set('静默回合', 30);
        world.timers.push(item);
        return true;
      }
    }
  }
  return false;
}

function rustItem(actor, item, { data, effects }) {
  if (item.材质 === data.materials.铁质 && !item.自定义数据.get('不可破坏')) {
    if (effects.getRandom(actor).call(void 0) < 0.15) {
      const rust = item.自定义数据.get('锈蚀度') || 0;
      item.自定义数据.set('锈蚀度', rust + 1);
      // Optional/legacy durability fields are not necessarily numeric. Rust still applies,
      // but nondurable items must never gain NaN and invalidate the authoritative state.
      if (Number.isFinite(item.自定义数据.get('耐久'))) {
        const durability = Math.max(0, item.自定义数据.get('耐久') - 2);
        item.自定义数据.set('耐久', durability);
        if (durability <= 0) {
          effects.getDestroyItem(actor).call(void 0, item.唯一标识, true);
          effects
            .getNotify(actor)
            .call(
              void 0,
              `你的 ${Reflect.apply(effects.getItemName(actor, item), item, [])} 在水中彻底锈蚀损坏了！`,
              '错误',
            );
        } else {
          effects
            .getNotify(actor)
            .call(
              void 0,
              `你的 ${Reflect.apply(effects.getItemName(actor, item), item, [])} 在水中生锈了！`,
              '警告',
            );
        }
      }
      return true;
    }
  }
  return false;
}

function applyWater(actor, ports) {
  let soaked = false;
  getActiveEquipment(actor)
    .filter((item) => item != null)
    .forEach((item) => {
      assertItemOwner(actor, item);
      if (soakItem(actor, item, ports)) soaked = true;
      if (rustItem(actor, item, ports)) soaked = true;
    });
  if (soaked) ports.effects.getNotify(actor).call(void 0, '你的背包进水了！', '警告');
  const fire = actor.statuses.find((status) => status.类型 === '火焰');
  if (fire) {
    Reflect.apply(ports.effects.getRemoveStatus(actor, fire), fire, []);
    ports.effects.getNotify(actor).call(void 0, '你在水中熄灭了火焰！', '成功');
  }
}

function applyBloodWater(actor, cell, { data, effects }) {
  const maximumHealth = 100 + (actor.attributes.最大生命值加成 || 0);
  const recovery = Math.floor(maximumHealth * 0.05);
  // 当前生命值 is absolute HP (伤害玩家 subtracts points and caps healing at 100 + bonus); v1535 read
  // it here as a percentage, so with a max-HP bonus heals were scaled wrong and capped at 100
  // (bugfix audit health-absolute-heals).
  const currentHealth = actor.attributes.当前生命值;
  if (currentHealth < maximumHealth) {
    const nextHealth = Math.min(maximumHealth, currentHealth + recovery);
    actor.attributes.当前生命值 = nextHealth;
    cell.环境 = data.environments.水;
    effects.getNotify(actor).call(void 0, `血水滋养了你，恢复了 ${recovery} 点生命！`, '成功');
    effects.getRefreshEquipment(actor).call(void 0);
  }
}

/** Independent checks are intentional: an effect may change the cell's environment. */
export function applyLandingEnvironment(actor, cell, ports) {
  if (cell.环境 === ports.data.environments.岩浆) {
    applyLava(actor, ports);
    // A lethal callback can also change the cell; it must not then heal or add
    // potion effects to the retired native recipient through the next branch.
    if (ports.effects.canAddLandingStatus?.(actor) === false) return;
  }
  if (cell.环境 === ports.data.environments.水) applyWater(actor, ports);
  if (cell.环境 === ports.data.environments.血水) applyBloodWater(actor, cell, ports);
  if (cell.环境 === ports.data.environments.药水水域) {
    ports.effects.getPotionArea(actor).call(void 0, actor.position, cell);
  }
}
