import { petManagementStyles } from './styles.js';
import { escapeText } from '../text.js';

export function renderPetInfo(panel, view) {
  panel.innerHTML = `
			<h3>${escapeText(view.title)} (等级 ${view.level})</h3>
			<div class="宠物状态栏">
			     <span>生命:</span>
			     <div class="条容器">
			        <div class="宠物血量条" style="width: ${petManagementStyles.progressWidth(view.health, view.maximumHealth)};"></div>
			        <span class="宠物血量文本">${view.health} / ${view.maximumHealth}</span>
			    </div>
			     <span>经验:</span>
			    <div class="宠物经验条容器">
			        <div class="宠物经验条" style="width: ${petManagementStyles.progressWidth(view.experience, view.requiredExperience, 100)};"></div>
			        <span class="宠物经验文本">${view.experience} / ${view.requiredExperience}</span>
			    </div>
			</div>
			<div class="宠物属性">
			    <span>攻击力: ${view.attack ?? '—'}</span>
			    <span>防御力: ${view.defense ?? '—'}</span>
			</div>
			<p style="${petManagementStyles.statusTextStyle}">状态: ${view.dormant ? '休眠中' : view.deployed ? '已出战' : view.deployed === false ? '背包中' : '活跃'}</p>
			        `;
}

export function renderPetSkill(node, skill) {
  node.className = '宠物技能';
  node.innerHTML = `
    <p><strong>${escapeText(skill.name)}</strong> (等级 ${skill.level})</p>
    <p>${escapeText(skill.description)}</p>
  `;
}

export function createPetSlot(create, slot) {
  const node = create('div');
  node.className = '宠物装备槽';
  node.dataset.槽位 = slot;
  const label = create('span');
  label.className = '宠物装备槽位名';
  label.textContent = slot;
  node.appendChild(label);
  return node;
}

export function petEquipmentIdentity(create, classes, item, readName) {
  const row = create('div');
  row.className = classes.row;
  const icon = create('span');
  icon.className = classes.icon;
  icon.textContent = item.icon;
  if (item.color) icon.style.color = item.color;
  const name = create('span');
  name.className = classes.name;
  name.textContent = readName();
  return { row, icon, name };
}

export const equippedClasses = { row: '宠物已装备物品', icon: '宠物装备图标', name: '宠物装备名称' };
export const choiceClasses = { row: '宠物可选装备', icon: '宠物可选装备图标', name: '宠物可选装备名称' };
