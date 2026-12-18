/**
 * Sokoban rule/type closure.
 *
 * The classes remain named legacy types because saves and editor scripts use
 * those identities.  All mutable/runtime capabilities arrive through ports;
 * the rules do not read a global game object.
 */

export function createSokobanTypes(ports) {
  // Several rooms generate concurrently, yielding between batches, and anything that runs in
  // between (frames, floor-switch timers) also draws from the shared prng. v1535 therefore built a
  // different puzzle on the same seed from run to run (bugfix audit sokoban-determinism). Each
  // generator now takes one seed from the prng when it is constructed, at a fixed point of floor
  // generation, and draws from its own stream while one of its batches runs.
  let activeRandom = null;
  // Native generation leases are transient execution state, never serialized class fields.
  const nativeGenerationScopes = new WeakMap();
  const random = () => (activeRandom ? activeRandom() : ports.random());
  const seededStream = (seed) => {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const tileTypes = () => ports.data.tileTypes;
  const directions = () => ports.data.directions;

  class 状态节点 {
    constructor() {
      this.当前状态 = null;
      this.下一个状态 = null;
      this.父状态 = null;
      this.深度 = 0;
    }
    是否包含(待查状态) {
      if (this.当前状态 && this.当前状态.是否相等(待查状态)) return true;
      if (this.下一个状态) return this.下一个状态.是否包含(待查状态);
      return false;
    }
    添加状态(待加状态) {
      if (!this.当前状态) {
        this.当前状态 = 待加状态;
        return this;
      }
      if (this.下一个状态) return this.下一个状态.添加状态(待加状态);

      const 新节点 = new 状态节点();
      新节点.当前状态 = 待加状态;
      this.下一个状态 = 新节点;
      return 新节点;
    }
  }

  class 状态 {
    constructor(宽度, 高度) {
      this.宽度 = 宽度;
      this.高度 = 高度;
      this.瓦片 = null;
      this.角色X = 0;
      this.角色Y = 0;
      this.箱子位置 = [];
    }

    设置关卡(瓦片数组) {
      const tiles = tileTypes();
      this.瓦片 = 瓦片数组;
      this.箱子位置 = [];
      for (let i = 0; i < this.高度; i++) {
        for (let j = 0; j < this.宽度; j++) {
          const tile = this.瓦片[i * this.宽度 + j];
          if (tile === tiles.角色 || tile === tiles.位于目标点上的角色) {
            this.角色X = j;
            this.角色Y = i;
          } else if (tile === tiles.箱子 || tile === tiles.位于目标点上的箱子) {
            this.箱子位置.push({ x: j, y: i });
          }
        }
      }
    }

    是否胜利() {
      const tiles = tileTypes();
      for (const pos of this.箱子位置) {
        if (this.瓦片[pos.y * this.宽度 + pos.x] === tiles.箱子) return false;
      }
      return true;
    }

    克隆() {
      const 新状态 = new 状态(this.宽度, this.高度);
      新状态.瓦片 = [...this.瓦片];
      新状态.角色X = this.角色X;
      新状态.角色Y = this.角色Y;
      新状态.箱子位置 = this.箱子位置.map((p) => ({ ...p }));
      return 新状态;
    }

    是否相等(待比状态) {
      if (this.角色X !== 待比状态.角色X || this.角色Y !== 待比状态.角色Y) return false;
      if (this.箱子位置.length !== 待比状态.箱子位置.length) return false;
      const 瓦片 = this.瓦片;
      const 待比瓦片 = 待比状态.瓦片;
      for (let index = 0; index < 瓦片.length; index++) if (瓦片[index] !== 待比瓦片[index]) return false;
      return true;
    }

    角色泛洪填充() {
      // One breadth-first pass from every player cell; v1535 re-swept the
      // whole board until nothing changed, which reaches the same cells.
      const tiles = tileTypes();
      const 待扩展 = [];
      for (let idx = 0; idx < this.瓦片.length; idx++) {
        const t = this.瓦片[idx];
        if (t === tiles.角色 || t === tiles.位于目标点上的角色) 待扩展.push(idx);
      }
      for (let k = 0; k < 待扩展.length; k++) {
        const idx = 待扩展[k];
        const i = Math.floor(idx / this.宽度);
        const j = idx - i * this.宽度;
        if (this.可以踏入(this.瓦片, i - 1, j, tiles)) 待扩展.push(idx - this.宽度);
        if (this.可以踏入(this.瓦片, i + 1, j, tiles)) 待扩展.push(idx + this.宽度);
        if (this.可以踏入(this.瓦片, i, j - 1, tiles)) 待扩展.push(idx - 1);
        if (this.可以踏入(this.瓦片, i, j + 1, tiles)) 待扩展.push(idx + 1);
      }
    }

    可以踏入(t, i, j, tiles = tileTypes()) {
      // Bounds are checked per axis: a flat index check let the flood fill
      // step from one row's end onto the next row's start.
      if (i < 0 || i >= this.高度 || j < 0 || j >= this.宽度) return false;
      const idx = i * this.宽度 + j;
      if (t[idx] === tiles.地板) {
        t[idx] = tiles.角色;
        return true;
      }
      if (t[idx] === tiles.目标点) {
        t[idx] = tiles.位于目标点上的角色;
        return true;
      }
      return false;
    }

    箱子被推动(i, j, d) {
      const directionsValue = directions();
      const tiles = tileTypes();
      let 新i, 新j, 角色i, 角色j;
      if (d === directionsValue.上) {
        新i = i - 1;
        新j = j;
        角色i = i + 1;
        角色j = j;
      }
      if (d === directionsValue.下) {
        新i = i + 1;
        新j = j;
        角色i = i - 1;
        角色j = j;
      }
      if (d === directionsValue.左) {
        新i = i;
        新j = j - 1;
        角色i = i;
        角色j = j + 1;
      }
      if (d === directionsValue.右) {
        新i = i;
        新j = j + 1;
        角色i = i;
        角色j = j - 1;
      }

      if (新i < 0 || 新i >= this.高度 || 新j < 0 || 新j >= this.宽度) return null;
      // The pushing player must stand inside the room too; a flat index for
      // column -1 or 宽度 wrapped onto the neighbouring row.
      if (角色i < 0 || 角色i >= this.高度 || 角色j < 0 || 角色j >= this.宽度) return null;

      const playerTile = this.瓦片[角色i * this.宽度 + 角色j];
      if (playerTile !== tiles.角色 && playerTile !== tiles.位于目标点上的角色) return null;

      const boxTile = this.瓦片[i * this.宽度 + j];
      if (boxTile !== tiles.箱子 && boxTile !== tiles.位于目标点上的箱子) return null;

      const destTile = this.瓦片[新i * this.宽度 + 新j];
      if (destTile === tiles.墙壁 || destTile === tiles.箱子 || destTile === tiles.位于目标点上的箱子)
        return null;

      const 结果状态 = this.克隆();
      for (let r = 0; r < 结果状态.高度; r++) {
        for (let c = 0; c < 结果状态.宽度; c++) {
          const tile = 结果状态.瓦片[r * 结果状态.宽度 + c];
          if (tile === tiles.角色) 结果状态.瓦片[r * 结果状态.宽度 + c] = tiles.地板;
          if (tile === tiles.位于目标点上的角色) 结果状态.瓦片[r * 结果状态.宽度 + c] = tiles.目标点;
        }
      }

      if (结果状态.瓦片[新i * 结果状态.宽度 + 新j] === tiles.地板)
        结果状态.瓦片[新i * 结果状态.宽度 + 新j] = tiles.箱子;
      else if (结果状态.瓦片[新i * 结果状态.宽度 + 新j] === tiles.目标点)
        结果状态.瓦片[新i * 结果状态.宽度 + 新j] = tiles.位于目标点上的箱子;

      if (boxTile === tiles.箱子) 结果状态.瓦片[i * 结果状态.宽度 + j] = tiles.地板;
      else 结果状态.瓦片[i * 结果状态.宽度 + j] = tiles.目标点;

      if (结果状态.瓦片[i * 结果状态.宽度 + j] === tiles.地板)
        结果状态.瓦片[i * 结果状态.宽度 + j] = tiles.角色;
      else 结果状态.瓦片[i * 结果状态.宽度 + j] = tiles.位于目标点上的角色;

      const boxIndex = 结果状态.箱子位置.findIndex((p) => p.x === j && p.y === i);
      if (boxIndex > -1) 结果状态.箱子位置[boxIndex] = { x: 新j, y: 新i };

      结果状态.角色X = j;
      结果状态.角色Y = i;
      return 结果状态;
    }

    是否死锁() {
      return this.是否墙角死锁() || this.是否田字死锁();
    }

    是否墙角死锁() {
      const tiles = tileTypes();
      // Outside the room counts as wall, matching the push rule above.
      const 是墙 = (i, j) =>
        i < 0 || i >= this.高度 || j < 0 || j >= this.宽度 || this.瓦片[i * this.宽度 + j] === tiles.墙壁;
      for (const pos of this.箱子位置) {
        if (this.瓦片[pos.y * this.宽度 + pos.x] === tiles.箱子) {
          const i = pos.y;
          const j = pos.x;
          const 上墙 = 是墙(i - 1, j);
          const 下墙 = 是墙(i + 1, j);
          const 左墙 = 是墙(i, j - 1);
          const 右墙 = 是墙(i, j + 1);
          if ((上墙 || 下墙) && (左墙 || 右墙)) return true;
        }
      }
      return false;
    }

    是否田字死锁() {
      const tiles = tileTypes();
      // Created once per call: the bundle's keepNames wraps every closure
      // creation in a defineProperty, which made the per-cell closure the
      // solver's hottest path.
      const isBoxOrWall = (tile) =>
        tile === tiles.箱子 || tile === tiles.墙壁 || tile === tiles.位于目标点上的箱子;
      for (let i = 0; i < this.高度 - 1; i++) {
        for (let j = 0; j < this.宽度 - 1; j++) {
          const p1 = this.瓦片[i * this.宽度 + j];
          const p2 = this.瓦片[i * this.宽度 + j + 1];
          const p3 = this.瓦片[(i + 1) * this.宽度 + j];
          const p4 = this.瓦片[(i + 1) * this.宽度 + j + 1];
          if (isBoxOrWall(p1) && isBoxOrWall(p2) && isBoxOrWall(p3) && isBoxOrWall(p4)) {
            if (p1 === tiles.箱子 || p2 === tiles.箱子 || p3 === tiles.箱子 || p4 === tiles.箱子) return true;
          }
        }
      }
      return false;
    }
  }

  class 求解器 {
    constructor(初始状态) {
      this.宽度 = 初始状态.宽度;
      this.高度 = 初始状态.高度;
      this.最大迭代次数 = 10000;
      this.最大内存节点数 = 25000;
      this.哈希表大小 = Math.max(1009, this.高度 * this.宽度 * 7);
      this.状态节点表 = Array.from({ length: this.哈希表大小 }, () => new ports.types.stateNode());
      const 新状态 = 初始状态.克隆();
      新状态.角色泛洪填充();
      this.未探索列表 = [this.添加状态(新状态)];
      this.步骤列表 = [];
      this.迭代次数 = 0;
      this.总节点数 = 1;
    }
    计算哈希(待算状态) {
      let 哈希 = 0;
      const 素数1 = 31;
      const 素数2 = 37;
      for (const pos of 待算状态.箱子位置)
        哈希 = (哈希 * 素数1 + (pos.y * this.宽度 + pos.x) * 素数2) % this.哈希表大小;
      return Math.abs(哈希);
    }
    添加状态(待加状态) {
      const 哈希码 = this.计算哈希(待加状态);
      this.总节点数++;
      return this.状态节点表[哈希码].添加状态(待加状态);
    }
    是否包含(待查状态) {
      const 哈希码 = this.计算哈希(待查状态);
      return this.状态节点表[哈希码].是否包含(待查状态);
    }
    运行() {
      this.迭代次数 = 0;
      const allDirections = [directions().上, directions().下, directions().左, directions().右];
      while (this.迭代次数 < this.最大迭代次数 && this.总节点数 < this.最大内存节点数) {
        if (this.未探索列表.length === 0) return -1;
        this.迭代次数++;
        const 当前节点 = this.未探索列表.shift();
        const 深度 = 当前节点.深度;
        const 当前状态 = 当前节点.当前状态;
        if (深度 > 80) continue;
        for (const boxPos of 当前状态.箱子位置) {
          const i = boxPos.y;
          const j = boxPos.x;
          for (let k = 0; k < 4; k++) {
            const 新状态 = 当前状态.箱子被推动(i, j, allDirections[k]);
            if (新状态) {
              新状态.角色泛洪填充();
              if (新状态.是否死锁() || this.是否包含(新状态)) continue;
              if (新状态.是否胜利()) {
                const 胜利节点 = this.添加状态(新状态);
                胜利节点.深度 = 深度 + 1;
                胜利节点.父状态 = 当前节点;
                let 临时节点 = 胜利节点;
                while (临时节点) {
                  this.步骤列表.unshift(临时节点);
                  临时节点 = 临时节点.父状态;
                }
                return 1;
              }
              const 新节点 = this.添加状态(新状态);
              新节点.深度 = 深度 + 1;
              新节点.父状态 = 当前节点;
              this.未探索列表.push(新节点);
            }
          }
        }
      }
      return 0;
    }
  }

  class 关卡生成 {
    constructor(宽度, 高度, 选项 = {}) {
      this.宽度 = 宽度;
      this.高度 = 高度;
      this.瓦片 = new Array(宽度 * 高度);
      this.已保存瓦片 = new Array(宽度 * 高度);
      this.最大生成尝试次数 = 选项.最大生成尝试次数 || 1000;
      this.可用地板位置 = [];
      const 地板 = tileTypes().地板;
      for (let i = 0; i < this.高度; i++) {
        for (let j = 0; j < this.宽度; j++) {
          this.瓦片[i * this.宽度 + j] = 地板;
          if (i > 0 && i < this.高度 - 1 && j > 0 && j < this.宽度 - 1)
            this.可用地板位置.push({ x: j, y: i });
        }
      }
      this.生成角色();
      this.保存();
    }
    生成随机项(type) {
      if (this.可用地板位置.length === 0) return false;
      const 随机索引 = Math.floor(random() * this.可用地板位置.length);
      const { x, y } = this.可用地板位置[随机索引];
      this.瓦片[y * this.宽度 + x] = type;
      this.可用地板位置.splice(随机索引, 1);
      return true;
    }
    生成角色() {
      return this.生成随机项(tileTypes().角色);
    }
    生成箱子() {
      return this.生成随机项(tileTypes().箱子);
    }
    生成墙壁() {
      return this.生成随机项(tileTypes().墙壁);
    }
    生成目标点() {
      return this.生成随机项(tileTypes().目标点);
    }
    保存() {
      this.已保存瓦片 = [...this.瓦片];
    }
    加载() {
      this.瓦片 = [...this.已保存瓦片];
      this.可用地板位置 = [];
      const 地板 = tileTypes().地板;
      for (let i = 1; i < this.高度 - 1; i++) {
        for (let j = 1; j < this.宽度 - 1; j++) {
          if (this.瓦片[i * this.宽度 + j] === 地板) this.可用地板位置.push({ x: j, y: i });
        }
      }
    }
  }

  class 关卡质量评估器 {
    constructor(宽度, 高度) {
      this.宽度 = 宽度;
      this.高度 = 高度;
    }
    评估关卡(level, solutionSteps, wallCount) {
      const minSteps = solutionSteps.length > 0 ? solutionSteps.length - 1 : 0;
      const score = minSteps;
      return { 分数: score, 是否高质量: score > 9 };
    }
  }

  class 推箱子关卡生成器 {
    constructor(宽度, 高度, 选项 = {}) {
      const nativeGeneration = 选项.nativeGeneration;
      if (nativeGeneration !== undefined) {
        const descriptors = Object.getOwnPropertyDescriptors(nativeGeneration);
        if (
          Reflect.ownKeys(descriptors).length !== 3 ||
          !['current', 'subscribe', 'maxAttempts'].every((key) =>
            Object.hasOwn(descriptors[key] ?? {}, 'value'),
          ) ||
          typeof descriptors.current.value !== 'function' ||
          typeof descriptors.subscribe.value !== 'function' ||
          !Number.isSafeInteger(descriptors.maxAttempts.value) ||
          descriptors.maxAttempts.value < 1 ||
          descriptors.maxAttempts.value > 2000
        )
          throw new TypeError('Invalid native Sokoban generation scope');
        nativeGenerationScopes.set(
          this,
          Object.freeze({
            current: descriptors.current.value,
            subscribe: descriptors.subscribe.value,
            maxAttempts: descriptors.maxAttempts.value,
          }),
        );
      }
      this.宽度 = 宽度;
      this.高度 = 高度;
      this.已生成关卡 = null;
      this.最少步数 = 0;
      this.迭代次数 = 0;
      this.墙壁数量 = 0;
      this.最大求解器迭代次数 = 选项.最大求解器迭代次数 || 5000;
      this.最大内存节点数 = 选项.最大内存节点数 || 15000;
      this.墙壁概率 = 选项.墙壁概率 || 0.5;
      this.箱子概率 = 选项.箱子概率 || 0.2;
      this.随机流 = seededStream(Math.floor(ports.random() * 4294967296));
      this.质量评估器 = new ports.types.qualityEvaluator(宽度, 高度);
    }
    计算墙壁数量() {
      if (!this.已生成关卡) return 0;
      return this.墙壁数量;
    }
    async 生成关卡(最大尝试次数 = 2000, 进度回调 = null) {
      return new Promise((resolve) => {
        const nativeGeneration = nativeGenerationScopes.get(this);
        let settled = false,
          unsubscribe = null,
          totalAttempts = 0;
        const finish = (value) => {
          if (settled) return false;
          settled = true;
          const stop = unsubscribe;
          unsubscribe = null;
          try {
            stop?.();
          } catch {}
          resolve(value);
          return false;
        };
        const nativeCurrent = () => {
          if (!nativeGeneration) return true;
          try {
            return nativeGeneration.current() === true;
          } catch {
            return false;
          }
        };
        if (nativeGeneration) {
          if (!nativeCurrent()) return finish({ 成功: false, 已取消: true });
          const stop = nativeGeneration.subscribe(() => finish({ 成功: false, 已取消: true }));
          if (typeof stop === 'function') {
            if (settled) {
              try {
                stop();
              } catch {}
            } else unsubscribe = stop;
          }
          if (settled) return;
        }
        let 最佳关卡 = null;
        let 最佳步数 = 0;
        let 已有有效关卡 = false;
        // Several attempts per scheduled hop: one hop per attempt hit the
        // nested-timer clamp (and background-tab throttling) 150 times a room.
        const 每批尝试次数 = 10;
        const 运行迭代 = () => {
          if (settled) return;
          if (!nativeCurrent()) return finish({ 成功: false, 已取消: true });
          const outer = activeRandom;
          activeRandom = this.随机流;
          try {
            for (let 批次 = 0; 批次 < 每批尝试次数; 批次++) if (!运行一次()) return;
          } finally {
            activeRandom = outer;
          }
          if (settled) return;
          try {
            ports.schedule(运行迭代, 0);
          } catch (error) {
            if (nativeGeneration) return finish({ 成功: false, 已取消: !nativeCurrent() });
            throw error;
          }
        };
        // Returns true when the next attempt may run in the same hop.
        const 运行一次 = () => {
          if (settled) return false;
          if (!nativeCurrent()) return finish({ 成功: false, 已取消: true });
          if (nativeGeneration && totalAttempts >= nativeGeneration.maxAttempts)
            return finish({ 成功: false });
          totalAttempts++;
          try {
            if (!this.已生成关卡) {
              this.已生成关卡 = new ports.types.levelGenerator(this.宽度, this.高度);
              this.墙壁数量 = 0;
            }
            if (进度回调) {
              进度回调({
                迭代: this.迭代次数,
                最大尝试: 最大尝试次数,
                进度: Math.floor((this.迭代次数 / 最大尝试次数) * 100),
              });
            }
            if (random() < this.墙壁概率 && this.已生成关卡.生成墙壁()) this.墙壁数量++;
            if (random() < this.箱子概率) {
              this.已生成关卡.生成箱子();
              this.已生成关卡.生成目标点();
            }
            const 状态实例 = new ports.types.state(this.宽度, this.高度);
            状态实例.设置关卡([...this.已生成关卡.瓦片]);
            const 求解器实例 = new ports.types.solver(状态实例);
            求解器实例.最大迭代次数 = this.最大求解器迭代次数;
            求解器实例.最大内存节点数 = this.最大内存节点数;
            const 结果 = 求解器实例.运行();
            if (结果 === 1) {
              this.已生成关卡.保存();
              this.最少步数 = 求解器实例.步骤列表.length - 1;
              已有有效关卡 = true;
              const 当前游戏关卡 = this.转换为游戏格式();
              const 质量结果 = this.质量评估器.评估关卡(this.已生成关卡, 求解器实例.步骤列表, this.墙壁数量);
              if (!最佳关卡 || 质量结果.分数 > (最佳关卡.质量分数 || 0)) {
                最佳关卡 = 当前游戏关卡;
                最佳关卡.质量分数 = 质量结果.分数;
                最佳步数 = this.最少步数;
              }
              if (质量结果.是否高质量) {
                finish({ 成功: true, 关卡: 最佳关卡, 最少步数: 最佳步数 });
                return false;
              }
            } else {
              this.已生成关卡.加载();
              const 墙壁 = tileTypes().墙壁;
              this.墙壁数量 = this.已生成关卡.瓦片.filter((t) => t === 墙壁).length;
            }
            this.迭代次数++;
            if (this.迭代次数 >= 最大尝试次数) {
              if (最佳关卡) {
                finish({ 成功: true, 关卡: 最佳关卡, 最少步数: 最佳步数 });
              } else {
                if (nativeGeneration) return finish({ 成功: false });
                ports.console.warn('达到最大迭代次数但未找到任何解，重置并继续...');
                this.迭代次数 = 0;
                this.已生成关卡 = null;
                ports.schedule(运行迭代, 0);
              }
              return false;
            }
            return true;
          } catch (错误) {
            if (nativeGeneration) return finish({ 成功: false, 已取消: !nativeCurrent() });
            ports.console.error('生成推箱子关卡时出错，将重试:', 错误);
            this.迭代次数 = 0;
            this.已生成关卡 = null;
            ports.schedule(运行迭代, 0);
            return false;
          }
        };
        运行迭代();
      });
    }
    转换为游戏格式() {
      const tiles = tileTypes();
      const 游戏关卡 = {
        board: Array(this.高度)
          .fill(0)
          .map(() => Array(this.宽度).fill('floor')),
        playerPos: { x: 0, y: 0 },
        boxes: [],
        targets: [],
        wallCount: this.墙壁数量,
      };
      for (let i = 0; i < this.高度; i++) {
        for (let j = 0; j < this.宽度; j++) {
          const tile = this.已生成关卡.瓦片[i * this.宽度 + j];
          switch (tile) {
            case tiles.墙壁:
              游戏关卡.board[i][j] = 'wall';
              break;
            case tiles.目标点:
              游戏关卡.targets.push({ x: j, y: i });
              break;
            case tiles.箱子:
              游戏关卡.boxes.push({ x: j, y: i });
              break;
            case tiles.位于目标点上的箱子:
              游戏关卡.boxes.push({ x: j, y: i });
              游戏关卡.targets.push({ x: j, y: i });
              break;
            case tiles.角色:
              游戏关卡.playerPos = { x: j, y: i };
              break;
            case tiles.位于目标点上的角色:
              游戏关卡.playerPos = { x: j, y: i };
              游戏关卡.targets.push({ x: j, y: i });
              break;
          }
        }
      }
      return 游戏关卡;
    }
  }

  return {
    状态节点,
    状态,
    求解器,
    关卡生成,
    关卡质量评估器,
    推箱子关卡生成器,
  };
}
