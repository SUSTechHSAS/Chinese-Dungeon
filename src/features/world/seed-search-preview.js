export function generateSeedSearchPreview(seed, criteria, ports) {
  try {
    ports.world.当前层数 = criteria.level;
    ports.random.初始化随机数生成器.call(void 0, seed);
    for (let i = 0; i < ports.world.当前层数; i++) ports.game.prng.call(void 0);

    ports.generation.生成地牢.call(void 0);

    const targetRoom = ports.world.房间列表[criteria.roomId];
    if (!targetRoom) return false;

    for (let y = targetRoom.y; y < targetRoom.y + targetRoom.h; y++) {
      for (let x = targetRoom.x; x < targetRoom.x + targetRoom.w; x++) {
        const cell = ports.world.地牢[y]?.[x];
        if (cell && cell.关联物品 instanceof ports.constructors[criteria.itemName]) return true;
      }
    }

    return false;
  } catch (error) {
    ports.console.error(`Seed ${seed} generation failed:`, error);
    return false;
  } finally {
    ports.world.地牢 = [];
    ports.world.房间列表 = [];
    ports.world.上锁房间列表 = [];
    ports.world.所有怪物 = [];
    ports.world.门实例列表 = new Map();
    ports.world.房间地图 = Array(ports.world.地牢大小)
      .fill()
      .map(() => Array(ports.world.地牢大小).fill(-1));
    ports.world.已访问房间 = new Set();
    ports.world.所有计时器 = [];
    ports.world.当前天气效果 = [];
  }
}
