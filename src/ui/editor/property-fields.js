import { propertyRoomTypes } from '../../features/editor/property-schema.js';

/** Populate after allocation: room getters and DOM coercion are observable. */
export function appendPropertyOption(ports, select, populate) {
  const option = ports.document.createElement('option');
  populate(option);
  select.appendChild(option);
}

function createDirectionSelect(ports, parent, value) {
  const select = ports.document.createElement('select');
  const orientation =
    parent instanceof ports.types.门
      ? ports.world.地牢[parent.所在位置.y][parent.所在位置.x].doorOrientation
      : parent.doorOrientation;
  const directions = ['无'];
  if (orientation === 'NS') directions.push('N', 'S');
  else if (orientation === 'EW') directions.push('E', 'W');
  directions.forEach((direction) => {
    appendPropertyOption(ports, select, (option) => {
      option.value = direction === '无' ? '' : direction;
      option.textContent = direction;
      if (option.value === (value || '')) option.selected = true;
    });
  });
  return select;
}

function createRelatedRoomSelect(ports, value) {
  const select = ports.document.createElement('select');
  appendPropertyOption(ports, select, (option) => {
    option.value = '-1';
    option.textContent = '无';
  });
  ports.world.房间列表.forEach((room) => {
    if (!room) return;
    appendPropertyOption(ports, select, (option) => {
      option.value = room.id;
      option.textContent = `${room.名称} (ID: ${room.id})`;
      if (room.id === value) option.selected = true;
    });
  });
  return select;
}

/** A key's door id and a monster drop's key-room id share this selector. */
function createKeyRoomSelect(ports, value) {
  const select = ports.document.createElement('select');
  appendPropertyOption(ports, select, (option) => {
    option.value = '-1';
    option.textContent = '万能钥匙';
    if (parseInt(value) === -1) option.selected = true;
  });
  ports.world.上锁房间列表.forEach((lockedRoom) => {
    const room = ports.world.房间列表[ports.world.房间列表.findIndex((item) => item?.id == lockedRoom.id)];
    if (!room) return;
    appendPropertyOption(ports, select, (option) => {
      option.value = room.id;
      option.textContent = `${room.名称 || `房间 ${room.id}`}`;
      if (room.id === parseInt(value)) option.selected = true;
    });
  });
  return select;
}

function createColorIndexSelect(ports, value) {
  const select = ports.document.createElement('select');
  ports.data.颜色名表.forEach((name, index) => {
    appendPropertyOption(ports, select, (option) => {
      option.value = index;
      option.textContent = name;
      if (index === parseInt(value)) option.selected = true;
    });
  });
  return select;
}

function createMaterialSelect(ports, value) {
  const select = ports.document.createElement('select');
  const materials = Object.values(ports.data.材质);
  materials.forEach((material) => {
    appendPropertyOption(ports, select, (option) => {
      option.value = material;
      option.textContent = material;
      if (material === value) option.selected = true;
    });
  });
  return select;
}

function createRoomTypeSelect(ports, value) {
  const select = ports.document.createElement('select');
  propertyRoomTypes.forEach((type) => {
    appendPropertyOption(ports, select, (option) => {
      option.value = type;
      option.textContent = type;
      if (type === value) option.selected = true;
    });
  });
  return select;
}

function createPropertyInput(session, key, value, parent) {
  const { ports } = session;
  if (key === '颜色' && parent instanceof ports.types.文本展示框) {
    const input = ports.document.createElement('input');
    input.type = 'color';
    input.value = value;
    input.style.padding = '0';
    input.style.width = '100px';
    input.style.height = '30px';
    input.style.border = 'none';
    input.style.cursor = 'pointer';
    return input;
  }
  if (
    key === 'oneWayAllowedDirection' &&
    (parent instanceof ports.types.门 ||
      (parent instanceof ports.types.单元格 &&
        [ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(parent.背景类型)))
  ) {
    return createDirectionSelect(ports, parent, value);
  }
  if (key === '关联房间ID' && parent instanceof ports.types.门) {
    return createRelatedRoomSelect(ports, value);
  }
  if (
    (key === '钥匙对应房间ID' && parent === null) ||
    (key === '对应门ID' && parent instanceof ports.types.钥匙)
  ) {
    return createKeyRoomSelect(ports, value);
  }
  if (
    key === '颜色索引' &&
    ((parent instanceof ports.types.单元格 &&
      [ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(parent.背景类型)) ||
      parent instanceof ports.types.门 ||
      parent instanceof ports.types.钥匙 ||
      session.isRoom)
  ) {
    return createColorIndexSelect(ports, value);
  }
  if (key === '材质' && parent instanceof ports.types.物品) {
    return createMaterialSelect(ports, value);
  }
  if (typeof value === 'boolean') {
    const input = ports.document.createElement('input');
    input.type = 'checkbox';
    input.checked = value;
    return input;
  }
  if (key === '类型' && parent.id !== undefined) {
    return createRoomTypeSelect(ports, value);
  }
  const input = ports.document.createElement('input');
  input.type = typeof value === 'number' ? 'number' : 'text';
  input.value = value;
  input.style.width = typeof value === 'number' ? '100px' : '150px';
  return input;
}

/** Build one row; session supplies live UI/world ports, not the runtime. */
export function createPropertyField(session, key, value, parent, isCustom = false, updateTarget = parent) {
  const { ports } = session;
  const wrapper = ports.document.createElement('div');
  wrapper.style.cssText =
    'margin-bottom: 10px; display: flex; align-items: center; justify-content: space-between;';
  const label = ports.document.createElement('label');
  let text = key;
  if (key === 'isOneWay') {
    text = '是否单向';
    if (
      parent instanceof ports.types.单元格 &&
      ![ports.data.单元格类型.门, ports.data.单元格类型.上锁的门].includes(parent.背景类型)
    ) {
      return null;
    }
  }
  if (key === 'oneWayAllowedDirection') text = '允许方向';
  label.textContent = text;
  label.style.marginRight = '10px';
  wrapper.appendChild(label);

  const input = createPropertyInput(session, key, value, parent);
  input.style.marginLeft = 'auto';
  input.dataset.key = key;
  input.dataset.isCustom = isCustom;
  input.dataset.parent =
    updateTarget === 'isLockedFlag' ? 'isLockedFlag' : isCustom ? 'customData' : 'direct';
  if (updateTarget === '挑战状态') input.dataset.parentKey = '挑战状态';
  wrapper.appendChild(input);
  return wrapper;
}

export function appendEnvironmentField(session) {
  const { ports, target } = session;
  if (!(target instanceof ports.types.单元格)) return;
  const row = createPropertyField(session, '环境', target.环境, target);
  if (!row) return;
  const select = ports.document.createElement('select');
  const choices = [
    { value: '', text: '无' },
    { value: ports.data.环境类型.水, text: '水' },
    { value: ports.data.环境类型.草地, text: '草地' },
    { value: ports.data.环境类型.冰, text: '冰' },
    { value: ports.data.环境类型.岩浆, text: '岩浆' },
    { value: ports.data.环境类型.血冰, text: '血冰' },
  ];
  choices.forEach((choice) => {
    appendPropertyOption(ports, select, (option) => {
      option.value = choice.value;
      option.textContent = choice.text;
      if (choice.value === (target.环境 || '')) option.selected = true;
    });
  });
  select.dataset.key = '环境';
  row.replaceChild(select, row.querySelector('input, select, textarea'));
  select.style.marginLeft = 'auto';
  session.view.content.appendChild(row);
}
