/** Select values that remain text during the first property-save conversion. */
export const propertyTextSelectKeys = Object.freeze([
  '类型',
  'oneWayAllowedDirection',
  '对应门ID',
  '材质',
  '掉落物',
  '内容物类型',
  '内容物类名',
  '钥匙对应房间ID',
  '方向',
  '巡逻方向',
  '生成物类名',
  '监测状态',
  '通知形式',
  '激发开关',
  '切换开关',
  '侦测事件',
  '环境',
]);

/** One ordered vocabulary for the editor choices and room-content generation. */
export const propertyRoomKinds = Object.freeze(
  [
    { name: '房间' },
    { name: '挑战房间' },
    { name: '单向房间' },
    { name: '黑暗房间' },
    { name: '隐藏解谜棋盘', generatorSelector: 'getGenerateChess' },
    { name: '隐藏罐子房间', generatorSelector: 'getGenerateJars' },
    { name: '隐藏植物房间', generatorSelector: 'getGeneratePlants' },
    { name: '隐藏书库房间', generatorSelector: 'getGenerateLibrary' },
    { name: '隐藏药水房间', generatorSelector: 'getGeneratePotions' },
    { name: '隐藏推箱子房间', generatorSelector: 'getGenerateSokoban' },
  ].map((kind) => Object.freeze(kind)),
);

export const propertyRoomTypes = Object.freeze(propertyRoomKinds.map((kind) => kind.name));
