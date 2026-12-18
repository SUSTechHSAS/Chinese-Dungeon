import { assertItemOwner, getItemOwner } from '../items/ownership.js';
import {
  selectWeaponMethod,
  invokeWeaponMethod,
  callWeaponPort,
  invokeWeaponEffect,
  assignWeaponField,
} from './weapon-calls.js';

/** Apply one absolute heal; the caller owns its trigger, probability and phase. */
export function restoreWeaponHealth(weapon, amount, ports, actor = getItemOwner(weapon), scope) {
  const check = () => {
    assertItemOwner(actor, weapon);
    scope?.check();
  };
  check();
  const maxHealth = 100 + (callWeaponPort(scope, ports, 'getPlayerAttributes').最大生命值加成 || 0);
  check();
  // 当前生命值 is absolute HP (伤害玩家 subtracts points and caps healing at 100 + bonus); v1535 read
  // it here as a percentage, so with a max-HP bonus heals were scaled wrong and capped at 100
  // (bugfix audit health-absolute-heals).
  const currentHealth = callWeaponPort(scope, ports, 'getPlayerAttributes').当前生命值;
  check();
  const nextHealth = Math.min(maxHealth, currentHealth + amount);
  const increased = nextHealth > callWeaponPort(scope, ports, 'getPlayerAttributes').当前生命值;
  check();
  if (increased) {
    const attributes = callWeaponPort(scope, ports, 'getPlayerAttributes');
    check();
    assignWeaponField(scope, attributes, '当前生命值', nextHealth);
    check();
    const log = callWeaponPort(scope, ports, 'getLog');
    check();
    const name =
      actor === undefined
        ? invokeWeaponMethod(scope, weapon, selectWeaponMethod(scope, weapon, '获取名称'), [])
        : callWeaponPort(scope, ports, 'getWeaponName', [weapon]);
    const message = `${name} 吸取了 ${amount.toFixed(0)} 点生命！`;
    check();
    invokeWeaponEffect(scope, log, [message, '成功']);
    check();
    const showHUD = callWeaponPort(scope, ports, 'getShowHUD');
    check();
    invokeWeaponEffect(scope, showHUD);
  }
  check();
}

/** The sword rolls a second heal after the complete base attack, including its own life steal. */
export function applyVampiricRecovery(weapon, effectiveDamage, scope) {
  const { actor } = scope;
  assertItemOwner(actor, weapon);
  const { ports } = scope;
  if (effectiveDamage > 0) {
    let chance = weapon.自定义数据.get('吸血概率');
    let ratio = weapon.自定义数据.get('吸血比例');
    const buff = (weapon.自定义数据.get('fusedBuffs') || []).find(
      (entry) => entry.type === ports.getBuffType('生命偷取'),
    );
    if (buff) {
      chance = buff.value;
      ratio = buff.value;
    }
    assertItemOwner(actor, weapon);
    const random = ports.getRandom();
    assertItemOwner(actor, weapon);
    if (Reflect.apply(random, void 0, []) < chance) {
      assertItemOwner(actor, weapon);
      const amount = Math.ceil(effectiveDamage * ratio);
      restoreWeaponHealth(weapon, amount, ports, actor);
    }
    assertItemOwner(actor, weapon);
    return true;
  }
  return false;
}
