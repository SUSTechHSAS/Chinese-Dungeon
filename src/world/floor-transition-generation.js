import { namedFloors, SPECIAL_FLOOR_MINIMUM_SIZE } from './floor-definitions.js';
export function selectSpecialFloor(ports) {
  if (ports.game.自定义游戏设置.开启Boss战 && ports.world.当前层数 === namedFloors.maze.floor)
    return namedFloors.maze;
  if (ports.game.自定义游戏设置.开启Boss战 && ports.world.当前层数 === namedFloors.library.floor)
    return namedFloors.library;
  if (ports.world.当前层数 === namedFloors.final.floor) return namedFloors.final;
  if (ports.world.当前层数 > namedFloors.final.floor) return namedFloors.sunken;
  return null;
}
export function generateSpecialFloor(ports, policy) {
  if (ports.world.地牢大小 < SPECIAL_FLOOR_MINIMUM_SIZE) ports.world.地牢大小 = SPECIAL_FLOOR_MINIMUM_SIZE;
  Reflect.apply(ports.effects.getInitializeRandom(ports.actor), undefined, [ports.game.当前游戏种子]);
  Reflect.apply(ports.effects.getSpecialGenerator(ports.actor, policy.generator), undefined, []);
  if (policy.epilogue) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['喜悦...或是不甘？', '信息']);
    ports.game.彩蛋1触发 = true;
  }
}
const weatherPolicies = new Map([
  ['五层一次', { period: 5 }],
  ['三层一次', { period: 3 }],
  ['两层一次', { period: 2 }],
  ['大概率随机', { chance: 0.6 }],
  ['低概率随机', { chance: 0.2 }],
]);
export function shouldGenerateFloorWeather(ports, setting) {
  if (!(ports.world.当前层数 > 0)) return false;
  const policy = weatherPolicies.get(setting);
  if (!policy) return false;
  if (policy.period) return ports.world.当前层数 % policy.period === 0;
  return Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []) < policy.chance;
}
export function prepareOrdinaryFloor(ports) {
  ports.data.音效管理器.播放音效('下楼');
  Reflect.apply(ports.effects.getInitializeRandom(ports.actor), undefined, [ports.game.当前游戏种子]);
  for (let i = 0; i < ports.world.当前层数; i++)
    Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []);
  if (ports.world.当前层数 === 0) {
    ports.actor.activePets = [];
  }

  if (ports.actor.attributes.初始能量加成 > 0) {
    ports.actor.attributes.当前能量值 = Math.min(
      100,
      ports.actor.attributes.当前能量值 +
        (ports.actor.attributes.初始能量加成 / ports.game.自定义全局设置.初始能量值) * 100,
    );
  }
  ports.world.房间列表 = [];
  ports.world.上锁房间列表 = [];
  ports.world.所有怪物 = [];
  ports.world.所有计时器 = [];
  ports.world.已访问房间 = new Set();
  ports.world.房间地图 = Array(ports.world.地牢大小)
    .fill()
    .map(() => Array(ports.world.地牢大小).fill(-1));
  ports.world.门实例列表 = new Map();

  const 天气设置 = ports.game.自定义游戏设置.天气系统;
  if (shouldGenerateFloorWeather(ports, 天气设置)) {
    Reflect.apply(ports.effects.getGenerateWeather(ports.actor), undefined, []);
  } else {
    ports.world.当前天气效果 = [];
  }
}
export function finishOrdinaryFloor(ports) {
  ports.actor.position.x = ports.actor.spawnPosition.x;
  ports.actor.position.y = ports.actor.spawnPosition.y;
  Reflect.apply(ports.effects.getDraw(ports.actor), undefined, []);
}
