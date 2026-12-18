import { calculateIndicatorEdgePosition } from '../features/player/indicator-position.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { getDungeonCanvasElement } from '../ui/rendering/canvas-rect.js';
import { getLocalActor } from './actor-directory.js';
import { readCanvasRect } from '../ui/rendering/canvas-rect-batch.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';

const geometryPortsByRuntime = new WeakMap();
const nativeStairsByRuntime = new WeakMap();

function isNativeIndicatorView(runtime) {
  // Canvas initializer 786 precedes the later network-mode binding. A descriptor read
  // does not execute a legacy getter which is still in its temporal dead zone.
  const mode = Object.getOwnPropertyDescriptor(runtime.state?.network ?? {}, '联机模式');
  return (
    !runtime.disposed &&
    mode?.value === true &&
    runtime.session?.ready !== false &&
    runtime.session?.protocol?.enabled === true &&
    Number.isSafeInteger(runtime.session.protocol.revision) &&
    runtime.session.protocol.revision >= 0 &&
    runtime.session.transport?.connected !== false &&
    runtime.session.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true
  );
}

function findIndicatorStairs(runtime) {
  for (let y = 0; y < runtime.state.world.地牢大小; y++) {
    for (let x = 0; x < runtime.state.world.地牢大小; x++) {
      if (
        runtime.state.world.地牢[y]?.[x]?.类型 === runtime.data.单元格类型.楼梯下楼 ||
        runtime.state.world.地牢[y]?.[x]?.关联物品 instanceof runtime.types.旗帜
      )
        return { x, y };
    }
  }
  return null;
}

function getNativeIndicatorStairs(runtime) {
  const world = runtime.state.world;
  const roots = [
    runtime.state,
    runtime.session,
    runtime.session.protocol,
    world,
    world.地牢,
    world.地牢大小,
    world.当前层数,
    world.地牢生成方式,
    getWorldFloorEpoch(runtime),
    runtime.types,
    runtime.types.旗帜,
    runtime.data.单元格类型.楼梯下楼,
  ];
  const previous = nativeStairsByRuntime.get(runtime);
  // Native world updates replace their copy-on-write dungeon root before presentation.
  // Private gear/page/camera/DOM changes still execute the ordinary live checks below.
  if (previous && roots.every((value, index) => value === previous.roots[index])) return previous.target;
  const target = findIndicatorStairs(runtime);
  nativeStairsByRuntime.set(runtime, { roots, target });
  return target;
}

export function getIndicatorCanvasElementWithRuntime(runtime) {
  return getDungeonCanvasElement(runtime.platform.document);
}

export function getIndicatorCanvasRectWithRuntime(runtime) {
  // Also used by initializer 786: do not read later mode/capability state here.
  // Current DOM lookup handles canvas replacement without assigning the original const.
  return readCanvasRect(getIndicatorCanvasElementWithRuntime(runtime) ?? runtime.view.画布缓存);
}

function getGeometryPorts(runtime) {
  if (!geometryPortsByRuntime.has(runtime))
    geometryPortsByRuntime.set(runtime, {
      camera: {
        get x() {
          return runtime.state.render.当前相机X;
        },
        get y() {
          return runtime.state.render.当前相机Y;
        },
      },
      get cellSize() {
        return runtime.state.game.单元格大小;
      },
      get canvasRect() {
        if (isNativeIndicatorView(runtime)) return getIndicatorCanvasRectWithRuntime(runtime);
        return runtime.data.画布缓存Rect;
      },
    });
  return geometryPortsByRuntime.get(runtime);
}

export function calculateIndicatorEdgePositionForActor(runtime, actor, target) {
  return calculateIndicatorEdgePosition(actor, target, getGeometryPorts(runtime));
}

export function calculateIndicatorEdgePositionForLocalPlayer(runtime, target) {
  const actor = getLocalActor(runtime);
  return calculateIndicatorEdgePositionForActor(runtime, actor, target);
}

export function getActiveIndicatorEquipmentForRuntime(runtime) {
  return getActiveEquipment(getLocalActor(runtime));
}

export function updateObjectIndicatorsForRuntime(runtime) {
  const native = isNativeIndicatorView(runtime);
  // Geometry is read on demand by calculateIndicatorEdgePosition. Measuring here also
  // forced layout on every settled frame, even with no visible indicators.
  if (!native) nativeStairsByRuntime.delete(runtime);
  const writeStyle = (element, property, value) => {
    if (!native || element.style[property] !== value) element.style[property] = value;
  };
  const 容器 = runtime.platform.document.getElementById('怪物指示器容器');
  const 可见怪物 = new Set();

  runtime.state.world.所有怪物.forEach((怪物, index) => {
    if (怪物.状态 !== runtime.data.怪物状态.活跃) return;
    if (!怪物.追击玩家中) return;
    if (runtime.state.world.房间地图 && !isLocalDungeonCellVisible(runtime, 怪物.x, 怪物.y)) return;
    if (
      怪物 instanceof runtime.types.巨人部位 ||
      怪物 instanceof runtime.types.蜈蚣部位 ||
      (怪物 instanceof runtime.types.伪装怪物 && 怪物.伪装状态)
    )
      return;

    const 位置 = runtime.rules.indicators.计算精确边缘位置.call(void 0, 怪物);
    if (!位置) {
      if (runtime.state.game.指示器缓存.has(index)) runtime.state.game.指示器缓存.get(index).remove();
      return;
    }

    let 指示器 = runtime.state.game.指示器缓存.get(index);
    if (!指示器) {
      指示器 = runtime.platform.document.createElement('div');
      指示器.className = '怪物指示器';
      容器.appendChild(指示器);
      runtime.state.game.指示器缓存.set(index, 指示器);
    }
    if (native && 指示器.parentNode !== 容器) 容器.appendChild(指示器);

    writeStyle(指示器, 'transform', `translate(${位置.x}px, ${位置.y}px)`);
    可见怪物.add(index);
  });

  runtime.state.game.指示器缓存.forEach((指示器, key) => {
    if (!可见怪物.has(key)) {
      指示器.remove();
      runtime.state.game.指示器缓存.delete(key);
    }
  });
  const 玩家寻宝戒指列表 = getActiveIndicatorEquipmentForRuntime(runtime)
    .filter((v) => v != null)
    .filter((item) => item instanceof runtime.types.寻宝戒指);
  let 玩家寻宝戒指 = null;
  if (玩家寻宝戒指列表) {
    玩家寻宝戒指 = 玩家寻宝戒指列表.find(
      (item) => item.自定义数据.get('生效层数') === runtime.state.world.当前层数,
    );
  } else {
    const 指示器 = runtime.platform.document.querySelector('.折跃门指示器');
    if (指示器) {
      writeStyle(指示器, 'display', 'none');
    }
  }
  if (玩家寻宝戒指) {
    const 折跃门位置 = 玩家寻宝戒指.自定义数据.get('折跃门位置');
    if (折跃门位置) {
      const 屏幕位置 = runtime.rules.indicators.计算精确边缘位置.call(void 0, {
        x: 折跃门位置.x,
        y: 折跃门位置.y,
      });

      let 指示器 = runtime.platform.document.querySelector('.折跃门指示器');
      if (!指示器) {
        指示器 = runtime.platform.document.createElement('div');
        指示器.className = '怪物指示器 折跃门指示器';
        指示器.style.background = 'gold';
        指示器.style.boxShadow = '0 0 8px gold';
        容器.appendChild(指示器);
      }
      if (native && 指示器.parentNode !== 容器) 容器.appendChild(指示器);
      if (屏幕位置) {
        writeStyle(指示器, 'transform', `translate(${屏幕位置.x}px, ${屏幕位置.y}px)`);
        writeStyle(指示器, 'display', 'block');
      } else {
        writeStyle(指示器, 'display', 'none');
      }
    } else {
      const 指示器 = runtime.platform.document.querySelector('.折跃门指示器');
      if (指示器) {
        writeStyle(指示器, 'display', 'none');
      }
    }
  } else {
    const 指示器 = runtime.platform.document.querySelector('.折跃门指示器');
    if (指示器) {
      writeStyle(指示器, 'display', 'none');
    }
  }

  const 玩家定位器地图 = getActiveIndicatorEquipmentForRuntime(runtime).find(
    (item) => item instanceof runtime.types.定位器地图,
  );
  let 楼梯指示器 = runtime.platform.document.querySelector('.楼梯指示器');

  if (玩家定位器地图) {
    const 楼梯位置 = native ? getNativeIndicatorStairs(runtime) : findIndicatorStairs(runtime);

    if (楼梯位置) {
      const 屏幕位置 = runtime.rules.indicators.计算精确边缘位置.call(void 0, 楼梯位置);
      if (!楼梯指示器) {
        楼梯指示器 = runtime.platform.document.createElement('div');
        楼梯指示器.className = '怪物指示器 楼梯指示器';
        楼梯指示器.style.background = '#2196f3';
        楼梯指示器.style.boxShadow = '0 0 8px #2196f3';
        容器.appendChild(楼梯指示器);
      }
      if (native && 楼梯指示器.parentNode !== 容器) 容器.appendChild(楼梯指示器);

      if (屏幕位置) {
        writeStyle(楼梯指示器, 'transform', `translate(${屏幕位置.x}px, ${屏幕位置.y}px)`);
        writeStyle(楼梯指示器, 'display', 'block');
      } else {
        writeStyle(楼梯指示器, 'display', 'none');
      }
    } else if (楼梯指示器) {
      writeStyle(楼梯指示器, 'display', 'none');
    }
  } else if (楼梯指示器) {
    writeStyle(楼梯指示器, 'display', 'none');
  }
}
