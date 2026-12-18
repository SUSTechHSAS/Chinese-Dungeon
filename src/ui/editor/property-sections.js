import { appendEnvironmentField } from './property-fields.js';
import { renderMerchantProperties, renderExplorerProperties } from './property-lists.js';
import { renderDialogueProperties } from './property-dialogue.js';
import {
  renderPressureSwitch,
  renderSpawner,
  renderConveyor,
  renderPatrol,
  renderDetector,
  renderEmitter,
} from './property-mechanisms.js';
import { renderPotionContainer, renderJar, renderEnchantment } from './property-containers.js';
import { renderMonsterLoot, renderMonumentRewards } from './property-loot.js';
import { renderRecipe } from './property-recipe.js';
import { renderRoomProperties, renderRoomRewards } from './property-rooms.js';
import {
  renderWallProperties,
  renderPortal,
  renderNotice,
  renderArrow,
  renderCheckpoint,
  renderPulser,
  renderDirectFields,
  renderDoorProperties,
  renderKeyProperties,
  renderCustomFields,
} from './property-objects.js';
import { submitPropertyChanges } from './property-submit.js';

/** Keep classification ordered: some entities receive several sections, merchants have their own save. */
export function renderPropertySections(session) {
  const { target, ports, view } = session;
  view.content.innerHTML = '';
  appendEnvironmentField(session);
  if (target instanceof ports.types.压感开关) renderPressureSwitch(session);
  if (renderMerchantProperties(session)) return;
  if (target instanceof ports.types.药水桶 || target instanceof ports.types.药水弹)
    renderPotionContainer(session);
  if (target instanceof ports.types.自定义NPC) renderDialogueProperties(session);
  if (renderExplorerProperties(session)) return;
  if (target instanceof ports.types.刷怪笼) renderSpawner(session);
  if (target instanceof ports.types.传送带) renderConveyor(session);
  if (target instanceof ports.types.巡逻怪物) renderPatrol(session);
  if (target instanceof ports.types.怪物) renderMonsterLoot(session);
  else if (target instanceof ports.types.挑战石碑) renderMonumentRewards(session);
  else if (target instanceof ports.types.配方卷轴) renderRecipe(session);
  if (
    !(target instanceof ports.types.物品) &&
    !(target instanceof ports.types.怪物) &&
    !(target instanceof ports.types.门) &&
    !(target.id !== undefined)
  )
    renderWallProperties(session);
  renderPrimaryFields(session);
  if (target instanceof ports.types.门) renderDoorProperties(session);
  if (target instanceof ports.types.侦测器) renderDetector(session);
  else if (target instanceof ports.types.发生器) renderEmitter(session);
  if (target instanceof ports.types.钥匙) renderKeyProperties(session);
  if (target instanceof ports.types.罐子) renderJar(session);
  else if (target instanceof ports.types.附魔卷轴) renderEnchantment(session);
  if (
    target.自定义数据 instanceof Map &&
    !(target instanceof ports.types.告示牌) &&
    !(target instanceof ports.types.神秘商人) &&
    !(target instanceof ports.types.探险家) &&
    !session.isRoom &&
    !(target instanceof ports.types.侦测器) &&
    !(target instanceof ports.types.发生器)
  )
    renderCustomFields(session);
  const readRewards = session.isRoom ? renderRoomRewards(session) : null;
  view.save.onclick = () => submitPropertyChanges(session, readRewards);
}

function renderPrimaryFields(session) {
  const { target, ports } = session;
  if (session.isRoom) renderRoomProperties(session);
  else if (target instanceof ports.types.传送门) renderPortal(session);
  else if (target instanceof ports.types.告示牌) renderNotice(session);
  else if (target instanceof ports.types.箭头) renderArrow(session);
  else if (target instanceof ports.types.存档点) renderCheckpoint(session);
  else if (target instanceof ports.types.开关脉冲器) renderPulser(session);
  else renderDirectFields(session);
}
