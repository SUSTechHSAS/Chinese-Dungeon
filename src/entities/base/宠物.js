import { entityContent } from '../../application/entity-content-context.js';
import { resolvePetManagementContext } from '../../application/pet-management.js';
import {
  togglePetDeployment,
  interactWithPet,
  equipPetItem,
  unequipPetItem,
} from '../../features/pets/management.js';
import {
  getPetMovementDistance,
  enterPetDormancy,
  recoverPetHealth,
  upgradePet,
  grantPetExperience,
} from '../../features/pets/progression.js';
import { resolvePetMovementContext } from '../../application/pet-movement.js';
import { findPetCollectible, findPetFood } from '../../features/pets/foraging.js';
import { runPetAI, findPetEnemy } from '../../features/pets/ai.js';
import { movePetTo, teleportPetToOwner } from '../../features/pets/navigation.js';
import { resolvePetCombatContext } from '../../application/pet-combat.js';
import {
  attackPet,
  onPetOwnerAttack,
  absorbPetOwnerDamage,
  damagePet,
  triggerPetSkills,
} from '../../features/pets/combat.js';
import { resolvePetViewContext } from '../../application/pet-view.js';
import {
  usePet,
  openPetManagement,
  refreshPetManagement,
  createPetInfoPanel,
  updatePetInfoPanel,
  createPetEquipmentPanel,
  createPetAccessoryPanel,
  createPetEquipmentSlot,
  createPetEquippedItem,
  showPetAccessorySelection,
  showPetEquipmentSelection,
  createPetSelectableItem,
  createPetSkillPanel,
  getPetTooltip,
} from '../../ui/pets/management-view.js';

/**
 * entities/base/宠物
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/base/宠物';

export function install($game) {
  // Original statement 485, HTML line 33101
  $game.addInitializer(485, function () {
    $game.initialize(
      '宠物',
      class 宠物 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          const 饰品栏数量 = 配置.饰品栏数量 || 2;
          const 装备槽 = { 武器: null, 防具: null };
          for (let i = 1; i <= 饰品栏数量; i++) {
            装备槽[`饰品${i}`] = null;
          }

          super({
            类型: '宠物',
            名称: 配置.名称 || '宠物',
            图标: 配置.图标 || entityContent($game).state.render.图标映射.宠物,
            品质: 配置.品质 || 3,
            颜色索引: 配置.颜色索引 || 2,
            最大堆叠数量: 1,
            堆叠数量: 配置.堆叠数量 || 1,
            效果描述: 配置.效果描述 || '一只忠诚的伙伴。',
            强化: 配置.强化 || false,
            数据: {
              等级: 配置.等级 || 1,
              当前生命值: 配置.当前生命值 || 配置.最大生命值 || 100,
              最大生命值: 配置.最大生命值 || 100,
              基础攻击力: 配置.基础攻击力 || 5,
              基础防御力: 配置.基础防御力 || 2,
              经验值: 配置.经验值 || 0,
              升级所需经验: 配置.升级所需经验 || 20,
              升级所需金币: 配置.升级所需金币 || 30,
              技能: 配置.技能 || [],
              饰品栏数量: 饰品栏数量,
              装备: 装备槽,
              休眠中: false,
              每移动恢复量: 配置.每移动恢复量 || 1,
              光源范围: 1,
              ...配置.数据,
            },
          });
          if (this.强化) {
            this.自定义数据.set('升级所需金币', Math.round(this.自定义数据.get('升级所需金币') * 0.5));
            this.自定义数据.set('升级所需经验', Math.round(this.自定义数据.get('升级所需经验') * 0.5));
          }
          this.x = 配置.x ?? null;
          this.y = 配置.y ?? null;
          this.层数 = 配置?.层数 ?? entityContent($game).state.world.当前层数;
          this.是否已放置 = 配置.是否已放置 ?? false;
          this.伤害来源缓存 = null;
          this.回到玩家 = false;
        }

        get 移动距离() {
          return getPetMovementDistance(this, resolvePetManagementContext(this, $game));
        }

        使用() {
          return usePet(this, resolvePetViewContext(this, $game));
        }

        放出或召回() {
          return togglePetDeployment(this, resolvePetManagementContext(this, $game));
        }

        尝试互动() {
          return interactWithPet(this, resolvePetManagementContext(this, $game));
        }

        寻找可拾取物品() {
          return findPetCollectible(this, resolvePetMovementContext(this, $game));
        }
        寻找可食用的物品() {
          return findPetFood(this, resolvePetMovementContext(this, $game));
        }

        执行回合AI() {
          return runPetAI(this, resolvePetMovementContext(this, $game));
        }

        攻击(目标怪物列表) {
          return attackPet(this, 目标怪物列表, resolvePetCombatContext(this, $game));
        }

        寻找最近怪物目标() {
          return findPetEnemy(this, resolvePetMovementContext(this, $game));
        }

        移动到(目标实体) {
          return movePetTo(this, 目标实体, resolvePetMovementContext(this, $game));
        }

        瞬移到玩家身旁() {
          return teleportPetToOwner(this, resolvePetMovementContext(this, $game));
        }

        当玩家攻击(目标怪物列表) {
          return onPetOwnerAttack(this, 目标怪物列表, resolvePetCombatContext(this, $game));
        }

        当玩家被攻击(原始攻击力, 来源) {
          return absorbPetOwnerDamage(this, 原始攻击力, 来源, resolvePetCombatContext(this, $game));
        }

        受伤(伤害值, 来源 = null) {
          return damagePet(this, 伤害值, 来源, resolvePetCombatContext(this, $game));
        }

        进入休眠() {
          return enterPetDormancy(this, resolvePetManagementContext(this, $game));
        }

        恢复生命值() {
          return recoverPetHealth(this, resolvePetManagementContext(this, $game));
        }
        升级() {
          return upgradePet(this, resolvePetManagementContext(this, $game));
        }
        获得经验(经验值) {
          return grantPetExperience(this, 经验值, resolvePetManagementContext(this, $game));
        }
        装备物品(物品, 槽位) {
          return equipPetItem(this, 物品, 槽位, resolvePetManagementContext(this, $game));
        }
        卸下装备(槽位) {
          return unequipPetItem(this, 槽位, resolvePetManagementContext(this, $game));
        }
        触发技能(时机, 额外参数) {
          return triggerPetSkills(this, 时机, 额外参数, resolvePetCombatContext(this, $game));
        }
        打开宠物管理窗口() {
          return openPetManagement(this, resolvePetViewContext(this, $game));
        }
        更新宠物管理窗口() {
          return refreshPetManagement(this, resolvePetViewContext(this, $game));
        }
        创建基本信息面板() {
          return createPetInfoPanel(this, resolvePetViewContext(this, $game));
        }
        更新基本信息面板(面板) {
          return updatePetInfoPanel(this, 面板, resolvePetViewContext(this, $game));
        }
        创建装备面板() {
          return createPetEquipmentPanel(this, resolvePetViewContext(this, $game));
        }
        创建饰品面板() {
          return createPetAccessoryPanel(this, resolvePetViewContext(this, $game));
        }
        创建装备槽(槽位类型) {
          return createPetEquipmentSlot(this, 槽位类型, resolvePetViewContext(this, $game));
        }
        创建装备物品元素(物品, 槽位类型) {
          return createPetEquippedItem(this, 物品, 槽位类型, resolvePetViewContext(this, $game));
        }
        显示饰品选择(槽位类型) {
          return showPetAccessorySelection(this, 槽位类型, resolvePetViewContext(this, $game));
        }
        显示装备选择(槽位类型, 物品类型过滤 = null) {
          return showPetEquipmentSelection(this, 槽位类型, 物品类型过滤, resolvePetViewContext(this, $game));
        }
        创建可选装备元素(物品, 槽位类型) {
          return createPetSelectableItem(this, 物品, 槽位类型, resolvePetViewContext(this, $game));
        }
        创建技能面板() {
          return createPetSkillPanel(this, resolvePetViewContext(this, $game));
        }
        获取提示() {
          return getPetTooltip(this, resolvePetViewContext(this, $game));
        }
      },
    );
  });
}
