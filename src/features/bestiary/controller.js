import { generateBestiaryDungeon } from './dungeon.js';
import { enterBestiaryDungeon } from './session.js';

const applicationAdapters = new WeakMap();
const adapterMethods = [
  'getPorts',
  'openPartitionSelection',
  'closePartitionSelection',
  'hideMinimapOnSmallScreen',
  'bindSelectionButton',
];

export function registerLocalBestiaryApplicationAdapter(runtime, adapter) {
  if (!runtime || typeof runtime !== 'object') throw new TypeError('Bestiary runtime must be an object');
  if (adapterMethods.some((name) => typeof adapter?.[name] !== 'function'))
    throw new TypeError('Bestiary application adapter is incomplete');
  const previous = applicationAdapters.get(runtime);
  if (previous && previous !== adapter) throw new Error('Bestiary application adapter is already registered');
  applicationAdapters.set(runtime, adapter);
  return adapter;
}

function requireLocalBestiaryAdapter(runtime) {
  const adapter = applicationAdapters.get(runtime);
  if (!adapter) throw new TypeError('Bestiary requires the local application adapter');
  return adapter;
}
/**
 * features/bestiary/controller
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/bestiary/controller';

export function install($game) {
  /*
			读凭证按钮.addEventListener("click", () => {
			    const 凭证 = prompt("请输入死亡凭证:");
			    if (凭证) {
			        const parts = 凭证.split("-");
			        if (parts.length === 3) {
			            const L = parseInt(parts[0]);
			            if (!isNaN(L) && 验证死亡凭证(凭证, L)) {
			                alert(`凭证有效！记录最高层数：${L}`);
			            } else {
			                alert("无效的死亡凭证！");
			            }
			        } else {
			            alert("凭证格式错误！");
			        }
			    }
			});
			*/

  // Original statement 991, HTML line 63962
  $game.defineFunction('生成图鉴地牢', function 生成图鉴地牢(分区索引 = 0, 每层条目数 = 9) {
    return generateBestiaryDungeon(requireLocalBestiaryAdapter($game).getPorts(), 分区索引, 每层条目数);
  });

  // Original statement 992, HTML line 64303
  $game.defineFunction('进入图鉴地牢', function 进入图鉴地牢(分区索引, 每层条目数) {
    return enterBestiaryDungeon(requireLocalBestiaryAdapter($game).getPorts(), 分区索引, 每层条目数);
  });

  // Original statement 993, HTML line 64326
  $game.defineFunction('打开图鉴分区选择', function 打开图鉴分区选择() {
    return requireLocalBestiaryAdapter($game).openPartitionSelection();
  });

  // Original statement 994, HTML line 64389
  $game.defineFunction('关闭图鉴分区选择', function 关闭图鉴分区选择() {
    return requireLocalBestiaryAdapter($game).closePartitionSelection();
  });

  // Original statement 995, HTML line 64406
  $game.addInitializer(995, function () {
    requireLocalBestiaryAdapter($game).bindSelectionButton();
  });

  //初始化canvas();
  //初始化装备系统();
  // Original statement 996, HTML line 64412
  $game.addInitializer(996, function () {
    return requireLocalBestiaryAdapter($game).hideMinimapOnSmallScreen();
  });
}
