import { readHostWireCertificate } from './host-state-data.js';

const receipts = new WeakMap();
const noMotion = Object.freeze([]);
const sameScope = (left, right) =>
  left && ['world', 'dungeon', 'size', 'floor', 'mode', 'epoch'].every((key) => left[key] === right[key]);
const nativePointMatches = (source, point) => {
  const x = Object.getOwnPropertyDescriptor(source, 'x');
  const y = Object.getOwnPropertyDescriptor(source, 'y');
  return (
    x &&
    y &&
    Object.hasOwn(x, 'value') &&
    Object.hasOwn(y, 'value') &&
    x.value === point.x &&
    y.value === point.y
  );
};

/** Native identity stays private; failed attempts never advance a committed floor lifetime. */
export function createCapturedMonsterMotion() {
  let committed = null;
  return function begin(scope) {
    const previous = committed;
    const lifetime = sameScope(previous, scope)
      ? previous
      : { ...scope, token: Symbol('captured-monster-floor'), identities: new WeakMap(), nextId: 0 };
    const positions = [];
    const sources = new Map();
    let settled = false;
    return {
      monster(source, index, record) {
        if (
          settled ||
          !source ||
          typeof source !== 'object' ||
          index !== positions.length ||
          sources.has(source)
        )
          throw new TypeError('Invalid native monster motion source');
        const configuration = Object.getOwnPropertyDescriptor(record, '配置')?.value;
        const x = configuration && Object.getOwnPropertyDescriptor(configuration, 'x');
        const y = configuration && Object.getOwnPropertyDescriptor(configuration, 'y');
        const hp = configuration && Object.getOwnPropertyDescriptor(configuration, '当前生命值');
        if (
          ![x, y, hp].every((field) => field && Object.hasOwn(field, 'value')) ||
          !Number.isSafeInteger(x.value) ||
          !Number.isSafeInteger(y.value) ||
          x.value < 0 ||
          y.value < 0 ||
          x.value >= scope.size ||
          y.value >= scope.size ||
          !Number.isFinite(hp.value)
        )
          throw new TypeError('Invalid captured monster motion coordinates');
        let id = lifetime.identities.get(source);
        if (id === undefined) {
          if (!Number.isSafeInteger(++lifetime.nextId))
            throw new RangeError('Private monster identity exhausted');
          lifetime.identities.set(source, (id = lifetime.nextId));
        }
        const point = Object.freeze({ id, x: x.value, y: y.value, hp: hp.value });
        if (!nativePointMatches(source, point)) throw new TypeError('Native monster moved during projection');
        positions.push(point);
        sources.set(source, point);
      },
      commit(floor, current = () => true) {
        if (settled) throw new TypeError('Monster motion capture already settled');
        settled = true;
        try {
          if (!readHostWireCertificate(floor) || !Object.isFrozen(floor) || receipts.has(floor))
            throw new TypeError('Monster motion requires a new codec-sealed floor');
          const data = floor.地图数据;
          const monsters = data?.序列化怪物列表;
          if (
            floor.层数 !== scope.floor ||
            data?.地牢生成方式 !== scope.mode ||
            data?.序列化地牢格子.length !== scope.size ||
            !Array.isArray(monsters) ||
            monsters.length !== positions.length ||
            committed !== previous ||
            current() !== true
          )
            throw new TypeError('Monster motion floor source changed during projection');
          for (const [source, point] of sources)
            if (!nativePointMatches(source, point))
              throw new TypeError('Native monster moved during projection');
          for (let index = 0; index < positions.length; index++) {
            const point = positions[index];
            const monster = monsters[index];
            if (
              monster?.怪物索引 !== index ||
              monster.配置?.x !== point.x ||
              monster.配置?.y !== point.y ||
              monster.配置?.当前生命值 !== point.hp
            )
              throw new TypeError('Sealed monster motion disagrees with its native capture');
          }
          if (committed !== previous || current() !== true)
            throw new TypeError('Monster motion floor source changed during projection');
          // The receipt contains only a primitive lifetime token, primitive identities and coordinates.
          // No native monster/world reference survives here or becomes a wire field.
          receipts.set(floor, Object.freeze({ token: lifetime.token, positions: Object.freeze(positions) }));
          committed = lifetime;
        } finally {
          sources.clear();
        }
      },
    };
  };
}

/** Only two successful native captures in the same lifetime can prove an actual object's move. */
export function diffCapturedMonsterMotion(previous, next) {
  const before = receipts.get(previous);
  const after = receipts.get(next);
  if (!before || !after || before.token !== after.token) return noMotion;
  const origins = new Map(before.positions.map((point) => [point.id, point]));
  const moves = [];
  for (const point of after.positions) {
    const from = origins.get(point.id);
    if (!from || !(from.hp > 0) || !(point.hp > 0) || (from.x === point.x && from.y === point.y)) continue;
    moves.push(
      Object.freeze({
        起点: Object.freeze({ x: from.x, y: from.y }),
        终点: Object.freeze({ x: point.x, y: point.y }),
      }),
    );
  }
  return moves.length ? Object.freeze(moves) : noMotion;
}
