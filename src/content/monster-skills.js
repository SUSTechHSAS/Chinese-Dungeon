/**
 * content/monster-skills
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { getLocalMonsterTargetingScope } from '../application/monster-targeting.js';
export const id = 'content/monster-skills';

/**
 * Skills in this catalog are triggered by a monster attack or by being hit, and every effect used
 * to read the ambient player. The resolution below keeps the single-player behaviour identical and
 * follows the caster's own target, so a second player's pets are no longer hit from the first one.
 */
function resolveShadowSkillTarget($game, monster) {
  const scope = getLocalMonsterTargetingScope($game);
  const owner =
    scope.actors.find(
      (actor) =>
        actor.position === monster.目标 ||
        actor.activePets.includes(monster.目标) ||
        actor.summons.includes(monster.目标),
    ) ?? null;
  const actor = owner ?? scope.actors.find(() => true);
  return {
    actor,
    position: actor.position,
    pets: actor.activePets,
    now: scope.now,
    createPlayerStatusEffectForActor: scope.createPlayerStatusEffectForActor,
  };
}

export function install($game) {
  // Original statement 50, HTML line 7006
  $game.addInitializer(50, function () {
    $game.initialize('怪物技能池', {
      魔法师法杖技能: {
        名称: '魔法师法杖',
        最低等级: 10,
        学习概率: 0.08,
        触发时机: '攻击成功后',
        触发概率: 0.2,
        执行效果: (施法怪物, 参数) => {
          const 技能目标 = resolveShadowSkillTarget($game, 施法怪物);
          const 攻击模式 = Math.floor($game.state.game.prng.call(void 0) * 4);
          let 方向列表 = [];
          switch (攻击模式) {
            case 0:
              方向列表 = [
                { dx: 0, dy: -1 },
                { dx: 0, dy: 1 },
                { dx: -1, dy: 0 },
                { dx: 1, dy: 0 },
              ];
              break;
            case 1:
              方向列表 = [
                { dx: -1, dy: -1 },
                { dx: 1, dy: -1 },
                { dx: -1, dy: 1 },
                { dx: 1, dy: 1 },
              ];
              break;
            case 2:
            case 3:
              const 基本方向 = [
                { dx: 0, dy: -1 },
                { dx: 1, dy: 0 },
                { dx: 0, dy: 1 },
                { dx: -1, dy: 0 },
              ];
              const 旋转方向 =
                攻击模式 === 2
                  ? [
                      { dx: 1, dy: 0 },
                      { dx: 0, dy: 1 },
                      { dx: -1, dy: 0 },
                      { dx: 0, dy: -1 },
                    ]
                  : [
                      { dx: 0, dy: -1 },
                      { dx: -1, dy: 0 },
                      { dx: 0, dy: 1 },
                      { dx: 1, dy: 0 },
                    ];
              基本方向.forEach((起始方向) => {
                let 当前方向 = 起始方向,
                  当前X = 施法怪物.x,
                  当前Y = 施法怪物.y,
                  路径 = [],
                  层数 = 0;
                while (Math.abs(当前X - 施法怪物.x) + Math.abs(当前Y - 施法怪物.y) <= 施法怪物.攻击范围) {
                  层数++;
                  let 步数 = 层数 * 2 - 1;
                  if (层数 > 1) {
                    let 方向索引 = 旋转方向.findIndex((d) => d.dx === 当前方向.dx && d.dy === 当前方向.dy);
                    当前方向 = 旋转方向[(方向索引 + 1) % 4];
                    当前X += 当前方向.dx;
                    当前Y += 当前方向.dy;
                    if (
                      !$game.rules.movement.检查移动可行性.call(
                        void 0,
                        当前X - 当前方向.dx,
                        当前Y - 当前方向.dy,
                        当前X,
                        当前Y,
                      )
                    )
                      break;
                    if (技能目标.position.x === 当前X && 技能目标.position.y === 当前Y)
                      $game.rules.combat.伤害玩家.call(void 0, 施法怪物.攻击力, 施法怪物, 技能目标.actor);
                    路径.push({ x: 当前X, y: 当前Y });
                    步数--;
                  }
                  for (let i = 0; i < 步数; i++) {
                    当前X += 当前方向.dx;
                    当前Y += 当前方向.dy;
                    if (
                      !$game.rules.movement.检查移动可行性.call(
                        void 0,
                        当前X - 当前方向.dx,
                        当前Y - 当前方向.dy,
                        当前X,
                        当前Y,
                      )
                    )
                      break;
                    if (技能目标.position.x === 当前X && 技能目标.position.y === 当前Y)
                      $game.rules.combat.伤害玩家.call(void 0, 施法怪物.攻击力, 施法怪物, 技能目标.actor);
                    路径.push({ x: 当前X, y: 当前Y });
                  }
                  if (Math.abs(当前X - 施法怪物.x) + Math.abs(当前Y - 施法怪物.y) > 施法怪物.攻击范围) break;
                }
                $game.rules.effects.计划显示格子特效.call(void 0, 路径);
              });
              return;
          }
          方向列表.forEach((方向) => {
            let 当前X = 施法怪物.x + 方向.dx,
              当前Y = 施法怪物.y + 方向.dy,
              路径 = [];
            while (Math.abs(当前X - 施法怪物.x) + Math.abs(当前Y - 施法怪物.y) <= 施法怪物.攻击范围) {
              if (
                !$game.rules.movement.检查移动可行性.call(
                  void 0,
                  当前X - 方向.dx,
                  当前Y - 方向.dy,
                  当前X,
                  当前Y,
                )
              )
                break;
              if (技能目标.position.x === 当前X && 技能目标.position.y === 当前Y) {
                $game.rules.combat.伤害玩家.call(void 0, 施法怪物.攻击力, 施法怪物, 技能目标.actor);
                break;
              }
              路径.push({ x: 当前X, y: 当前Y });
              当前X += 方向.dx;
              当前Y += 方向.dy;
            }
            $game.rules.effects.计划显示格子特效.call(void 0, 路径);
          });
        },
      },
      回旋镖技能: {
        名称: '回旋镖',
        最低等级: 9,
        学习概率: 0.1,
        触发时机: '攻击成功后',
        触发概率: 0.2,
        执行效果: (施法怪物, 参数) => {
          const 技能目标 = resolveShadowSkillTarget($game, 施法怪物);
          const 寻找直线方向目标 = (使用者) => {
            const 方向列表 = [
              { dx: 0, dy: -1 },
              { dx: 0, dy: 1 },
              { dx: -1, dy: 0 },
              { dx: 1, dy: 0 },
            ];
            let 最近目标坐标 = null,
              最小距离 = Infinity;
            for (const 方向 of 方向列表) {
              let 当前X = 使用者.x,
                当前Y = 使用者.y;
              for (let i = 1; i <= 20; i++) {
                const 检查X = 使用者.x + 方向.dx * i,
                  检查Y = 使用者.y + 方向.dy * i;
                if (!$game.rules.movement.检查移动可行性.call(void 0, 当前X, 当前Y, 检查X, 检查Y)) break;
                if ($game.state.world.地牢[检查Y]?.[检查X]?.背景类型 === $game.data.单元格类型.墙壁) break;
                if (技能目标.position.x === 检查X && 技能目标.position.y === 检查Y) {
                  if (i < 最小距离) {
                    最小距离 = i;
                    最近目标坐标 = { x: 检查X, y: 检查Y };
                  }
                }
                技能目标.pets.forEach((pet) => {
                  if (pet.是否已放置 && pet.x === 检查X && pet.y === 检查Y) {
                    if (i < 最小距离) {
                      最小距离 = i;
                      最近目标坐标 = { x: 检查X, y: 检查Y };
                    }
                  }
                });
                当前X = 检查X;
                当前Y = 检查Y;
              }
            }
            return 最近目标坐标;
          };
          const 目标坐标 = 寻找直线方向目标(施法怪物);
          if (!目标坐标) return;
          const 飞出路径 = new $game.types.回旋镖({}).获取固定距离轴向路径(
            施法怪物.x,
            施法怪物.y,
            目标坐标.x,
            目标坐标.y,
          );
          if (飞出路径.length === 0) return;
          const 击中目标 = new Set();
          飞出路径.forEach((节点) => {
            if (
              技能目标.position.x === 节点.x &&
              技能目标.position.y === 节点.y &&
              !击中目标.has(技能目标.position)
            ) {
              $game.rules.combat.伤害玩家.call(void 0, 施法怪物.攻击力, 施法怪物, 技能目标.actor);
              击中目标.add(技能目标.position);
            }
            技能目标.pets.forEach((pet) => {
              if (pet.是否已放置 && pet.x === 节点.x && pet.y === 节点.y && !击中目标.has(pet)) {
                pet.受伤(施法怪物.攻击力, 施法怪物);
                击中目标.add(pet);
              }
            });
          });
          $game.rules.effects.计划显示格子特效.call(void 0, 飞出路径, '00FF00');
          $game.platform.setTimeout.call(
            void 0,
            () => {
              const 返回路径 = [...飞出路径].reverse();
              返回路径.forEach((节点) => {
                if (
                  技能目标.position.x === 节点.x &&
                  技能目标.position.y === 节点.y &&
                  !击中目标.has(技能目标.position)
                ) {
                  $game.rules.combat.伤害玩家.call(void 0, 施法怪物.攻击力 * 0.8, 施法怪物, 技能目标.actor);
                  击中目标.add(技能目标.position);
                }
                技能目标.pets.forEach((pet) => {
                  if (pet.是否已放置 && pet.x === 节点.x && pet.y === 节点.y && !击中目标.has(pet)) {
                    pet.受伤(施法怪物.攻击力 * 0.8, 施法怪物);
                    击中目标.add(pet);
                  }
                });
              });
              $game.rules.effects.计划显示格子特效.call(void 0, 返回路径, 'FFFF00');
            },
            450,
          );
        },
      },
      冲击: {
        名称: '冲击',
        最低等级: 5,
        学习概率: 0.15,
        触发时机: '攻击成功后',
        触发概率: 0.3,
        执行效果: (施法怪物, 参数) => {
          const 技能目标 = resolveShadowSkillTarget($game, 施法怪物);
          const 目标 = 参数.目标;
          if (!目标 || (目标.x === undefined && 目标.y === undefined)) return;
          const 距离 = Math.abs(施法怪物.x - 目标.x) + Math.abs(施法怪物.y - 目标.y);
          if (距离 > 3) return;
          const 击退距离 = 1 + (施法怪物.强化 ? 1 : 0);
          let dx = 目标.x - 施法怪物.x;
          let dy = 目标.y - 施法怪物.y;
          let 方向DX = 0,
            方向DY = 0;
          if (Math.abs(dx) > Math.abs(dy)) {
            方向DX = Math.sign(dx);
          } else {
            方向DY = Math.sign(dy);
          }

          if (目标 === 技能目标.position) {
            const { x: 最终X, y: 最终Y } = 施法怪物.计算最大甩飞位置(
              技能目标.position.x,
              技能目标.position.y,
              方向DX,
              方向DY,
              999,
            );
            if (最终X !== 技能目标.position.x || 最终Y !== 技能目标.position.y) {
              const 旧玩家X = 技能目标.position.x,
                旧玩家Y = 技能目标.position.y;
              技能目标.position.x = 最终X;
              技能目标.position.y = 最终Y;
              $game.rules.turns.处理玩家着陆效果.call(
                void 0,
                旧玩家X,
                旧玩家Y,
                技能目标.position.x,
                技能目标.position.y,
                技能目标.actor,
              );
              技能目标.actor.playerAnimation = {
                正在动画: true,
                旧逻辑X: 旧玩家X,
                旧逻辑Y: 旧玩家Y,
                目标逻辑X: 技能目标.position.x,
                目标逻辑Y: 技能目标.position.y,
                视觉X: 旧玩家X,
                视觉Y: 旧玩家Y,
                动画开始时间: 技能目标.now(),
              };
              $game.rules.camera.更新视口.call(void 0);
              $game.rules.notifications.添加日志.call(void 0, `${施法怪物.类型} 将你击退了！`, '警告');
            }
          } else if (目标 instanceof $game.types.宠物) {
            const { x: 最终X, y: 最终Y } = 施法怪物.计算最大甩飞位置(
              目标.x,
              目标.y,
              方向DX,
              方向DY,
              击退距离,
            );
            if (最终X !== 目标.x || 最终Y !== 目标.y) {
              目标.x = 最终X;
              目标.y = 最终Y;
              $game.rules.turns.处理宠物着陆效果.call(void 0, 目标, 目标.x, 目标.y, 最终X, 最终Y);
              $game.rules.notifications.添加日志.call(
                void 0,
                `${施法怪物.类型} 将 ${目标.名称} 击退了！`,
                '警告',
              );
            }
          }
        },
      },
      多重攻击: {
        名称: '多重攻击',
        最低等级: 8,
        学习概率: 0.1,
        触发时机: '攻击成功后',
        触发概率: 0.25,
        执行效果: (施法怪物, 参数) => {
          const 技能目标 = resolveShadowSkillTarget($game, 施法怪物);
          施法怪物.本回合行动次数 = (施法怪物.本回合行动次数 || 1) + 1;
          $game.rules.notifications.添加日志.call(void 0, `${施法怪物.类型} 发动了多重攻击！`, '警告');
        },
      },
      冰盾技能: {
        名称: '冰盾',
        最低等级: 4,
        学习概率: 0.2,
        触发时机: '受伤时',
        触发概率: 0.4,
        执行效果: (施法怪物, 参数) => {
          const 技能目标 = resolveShadowSkillTarget($game, 施法怪物);
          new $game.types.状态效果(
            '冰盾',
            '#ADD8E6',
            '❄️',
            5 + (施法怪物.强化 ? 3 : 0),
            null,
            null,
            施法怪物,
            1,
          );
          $game.rules.notifications.添加日志.call(void 0, `${施法怪物.类型} 身上凝结出了冰盾！`, '信息');
        },
      },
      喷火枪技能: {
        名称: '喷火枪',
        最低等级: 6,
        学习概率: 0.15,
        触发时机: '攻击成功后',
        触发概率: 0.2,
        执行效果: (施法怪物, 参数) => {
          const 技能目标 = resolveShadowSkillTarget($game, 施法怪物);
          const 范围 = 2 + (施法怪物.强化 ? 1 : 0);
          const 伤害 = 4 + (施法怪物.强化 ? 2 : 0) + Math.floor(施法怪物.等级 / 5);
          const 影响格子 = [];
          for (let dx = -范围; dx <= 范围; dx++) {
            for (let dy = -范围; dy <= 范围; dy++) {
              if ((dx === 0 || dy === 0) && !(dx === 0 && dy === 0)) {
                for (let i = 1; i <= 范围; i++) {
                  const 目标X = 施法怪物.x + dx * i;
                  const 目标Y = 施法怪物.y + dy * i;
                  if (
                    !$game.rules.movement.检查直线移动可行性.call(
                      void 0,
                      施法怪物.x,
                      施法怪物.y,
                      目标X,
                      目标Y,
                      true,
                    )
                  )
                    break;
                  影响格子.push({ x: 目标X, y: 目标Y });
                }
              }
            }
          }
          $game.rules.effects.计划显示格子特效.call(void 0, 影响格子, 'FFA500');
          影响格子.forEach(({ x, y }) => {
            if (技能目标.position.x === x && 技能目标.position.y === y)
              $game.rules.combat.伤害玩家.call(void 0, 伤害, `${施法怪物.类型}的喷火`, 技能目标.actor);
            技能目标.pets.forEach((pet) => {
              if (pet.是否已放置 && pet.x === x && pet.y === y) pet.受伤(伤害, `${施法怪物.类型}的喷火`);
            });
          });
          $game.rules.notifications.添加日志.call(void 0, `${施法怪物.类型} 喷射出了烈焰！`, '警告');
        },
      },
      斜方刀技能: {
        名称: '斜方刀',
        最低等级: 7,
        学习概率: 0.12,
        触发时机: '攻击成功后',
        触发概率: 0.25,
        执行效果: (施法怪物, 参数) => {
          const 技能目标 = resolveShadowSkillTarget($game, 施法怪物);
          const 伤害 = 5 + (施法怪物.强化 ? 3 : 0) + Math.floor(施法怪物.等级 / 4);
          const 影响格子 = [];
          const 斜向 = [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ];
          斜向.forEach(([dx, dy]) => {
            for (let i = 0; i <= 2; i++) {
              const 目标X = 施法怪物.x + dx * i;
              const 目标Y = 施法怪物.y + dy * i;
              if (
                $game.rules.movement.检查移动可行性.call(void 0, 施法怪物.x, 施法怪物.y, 目标X, 目标Y, true)
              ) {
                影响格子.push({ x: 目标X, y: 目标Y });
              } else break;
            }
          });
          $game.rules.effects.计划显示格子特效.call(void 0, 影响格子, 'C0C0C0');
          影响格子.forEach(({ x, y }) => {
            if (技能目标.position.x === x && 技能目标.position.y === y)
              $game.rules.combat.伤害玩家.call(void 0, 伤害, `${施法怪物.类型}的斜方斩`, 技能目标.actor);
            技能目标.pets.forEach((pet) => {
              if (pet.是否已放置 && pet.x === x && pet.y === y) pet.受伤(伤害, `${施法怪物.类型}的斜方斩`);
            });
          });
          $game.rules.notifications.添加日志.call(void 0, `${施法怪物.类型} 挥出了斜向刀光！`, '警告');
        },
      },
      扫帚技能: {
        名称: '扫帚',
        最低等级: 5,
        学习概率: 0.18,
        触发时机: '攻击成功后',
        触发概率: 0.3,
        执行效果: (施法怪物, 参数) => {
          const 技能目标 = resolveShadowSkillTarget($game, 施法怪物);
          const 伤害 = 8 + (施法怪物.强化 ? 4 : 0) + Math.floor(施法怪物.等级 / 3);
          const 攻击范围 = 3;
          const 目标 = 参数.目标;
          if (!目标) return;
          const dx = 目标.x - 施法怪物.x;
          const dy = 目标.y - 施法怪物.y;
          let 主轴;
          let 方向 = {};
          if (Math.abs(dx) >= Math.abs(dy)) {
            主轴 = 'x';
            方向.dx = dx === 0 ? 1 : Math.sign(dx);
            方向.dy = 0;
          } else {
            主轴 = 'y';
            方向.dx = 0;
            方向.dy = dy === 0 ? 1 : Math.sign(dy);
          }
          const 攻击格子 = new Set();
          for (let i = 1; i <= 攻击范围; i++) {
            const 宽度 = i * 2 - 1;
            for (let j = -Math.floor(宽度 / 2); j <= Math.floor(宽度 / 2); j++) {
              let 格子X, 格子Y;
              if (主轴 === 'x') {
                格子X = 施法怪物.x + i * 方向.dx;
                格子Y = 施法怪物.y + j;
              } else {
                格子X = 施法怪物.x + j;
                格子Y = 施法怪物.y + i * 方向.dy;
              }
              if (
                $game.rules.movement.检查直线移动可行性.call(void 0, 施法怪物.x, 施法怪物.y, 格子X, 格子Y)
              ) {
                攻击格子.add(`${格子X},${格子Y}`);
              }
            }
          }
          const 格式化攻击格子 = Array.from(攻击格子).map((coord) => {
            const [x, y] = coord.split(',').map(Number);
            return { x, y };
          });
          $game.rules.effects.计划显示格子特效.call(void 0, 格式化攻击格子, 'A9A9A9', 20);
          格式化攻击格子.forEach(({ x, y }) => {
            if (技能目标.position.x === x && 技能目标.position.y === y)
              $game.rules.combat.伤害玩家.call(void 0, 伤害, `${施法怪物.类型}的扫击`, 技能目标.actor);
            技能目标.pets.forEach((pet) => {
              if (pet.是否已放置 && pet.x === x && pet.y === y) pet.受伤(伤害, `${施法怪物.类型}的扫击`);
            });
          });
          $game.rules.notifications.添加日志.call(void 0, `${施法怪物.类型} 横扫了一片区域！`, '警告');
        },
      },
      冰冻法杖技能: {
        名称: '冰冻法杖',
        最低等级: 8,
        学习概率: 0.1,
        触发时机: '攻击成功后',
        触发概率: 0.15,
        执行效果: (施法怪物, 参数) => {
          const 技能目标 = resolveShadowSkillTarget($game, 施法怪物);
          const 范围 = 3 + (施法怪物.强化 ? 1 : 0);
          const 伤害 = 6 + (施法怪物.强化 ? 4 : 0) + Math.floor(施法怪物.等级 / 2);
          const 冻结几率 = 0.75;
          const 影响格子分层 = Array.from({ length: 范围 + 1 }, () => []);
          const 队列 = [{ x: 施法怪物.x, y: 施法怪物.y, 距离: 0 }];
          const 已访问 = new Set([`${施法怪物.x},${施法怪物.y}`]);
          影响格子分层[0].push();
          while (队列.length > 0) {
            const 当前 = 队列.shift();
            if (当前.距离 >= 范围) continue;
            const 方向 = [
              { dx: 1, dy: 0 },
              { dx: -1, dy: 0 },
              { dx: 0, dy: 1 },
              { dx: 0, dy: -1 },
            ];
            for (const { dx, dy } of 方向) {
              const 新X = 当前.x + dx;
              const 新Y = 当前.y + dy;
              const 位置键 = `${新X},${新Y}`;
              if (
                新X >= 0 &&
                新X < $game.state.world.地牢大小 &&
                新Y >= 0 &&
                新Y < $game.state.world.地牢大小 &&
                !已访问.has(位置键)
              ) {
                if (
                  $game.rules.pathfinding.检查视线.call(void 0, 施法怪物.x, 施法怪物.y, 新X, 新Y, 范围 + 1)
                ) {
                  已访问.add(位置键);
                  const 新距离 = 当前.距离 + 1;
                  影响格子分层[新距离].push({ x: 新X, y: 新Y });
                  队列.push({ x: 新X, y: 新Y, 距离: 新距离 });
                  if (技能目标.position.x === 新X && 技能目标.position.y === 新Y) {
                    $game.rules.combat.伤害玩家.call(void 0, 伤害, `${施法怪物.类型}的冰霜`, 技能目标.actor);
                    if ($game.state.game.prng.call(void 0) < 冻结几率) {
                      const createStatusEffect = 技能目标.createPlayerStatusEffectForActor(技能目标.actor);
                      createStatusEffect('冻结', '#2196F3', $game.state.render.图标映射.冰冻怪物, 2, 2);
                    }
                  }
                  技能目标.pets.forEach((pet) => {
                    if (pet.是否已放置 && pet.x === 新X && pet.y === 新Y) {
                      pet.受伤(伤害, `${施法怪物.类型}的冰霜`);
                      if ($game.state.game.prng.call(void 0) < 冻结几率)
                        new $game.types.状态效果('冻结', '#2196F3', '冰', 2, null, null, pet);
                    }
                  });
                }
              }
            }
          }
          影响格子分层.forEach((层内格子, 层级) => {
            if (层内格子.length > 0) {
              $game.platform.setTimeout.call(
                void 0,
                () => {
                  $game.rules.effects.计划显示格子特效.call(void 0, 层内格子, 'ADD8E6', 0);
                },
                层级 * 80,
              );
            }
          });
          $game.rules.notifications.添加日志.call(void 0, `${施法怪物.类型} 释放了刺骨的寒霜！`, '警告');
        },
      },
    });
  });
}
