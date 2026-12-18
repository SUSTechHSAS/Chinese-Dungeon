/** Shared floor identities; callers retain their distinct title and generation policies. */
// Keep the original fixed layouts on a canvas of at least 100 cells per side.
// Ordinary custom floors can be smaller; cached floors retain their own dimensions.
export const SPECIAL_FLOOR_MINIMUM_SIZE = 100;

export const namedFloors = Object.freeze({
  maze: Object.freeze({ floor: 5, title: '米诺陶的迷宫', generator: '生成迷宫关卡' }),
  library: Object.freeze({ floor: 10, title: '法师图书馆', generator: '生成法师图书馆' }),
  final: Object.freeze({ floor: 15, title: '最终战场', generator: '生成最终首领楼层' }),
  sunken: Object.freeze({ generator: '生成沉没的迷宫', epilogue: true }),
});
