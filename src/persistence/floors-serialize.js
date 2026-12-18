import { serializeFloor } from '../features/persistence/floors.js';
import { getLocalFloorSerializationPorts } from '../application/floor-serialization.js';

/**
 * persistence/floors-serialize
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'persistence/floors-serialize';

export function install($game) {
  // Original statement 984, HTML line 62880
  $game.defineFunction('序列化楼层', function 序列化楼层(层号, 楼层原始数据, 全局物品标识映射) {
    return serializeFloor(层号, 楼层原始数据, 全局物品标识映射, getLocalFloorSerializationPorts($game));
  });
}
