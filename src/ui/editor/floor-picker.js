import { selectEditorImportFloor } from '../../features/editor/floor-template.js';

export function openEditorFloorPicker(serialized, ports) {
  const save = JSON.parse(serialized);
  const list = ports.document.getElementById('楼层选择列表');
  const overlay = ports.document.getElementById('楼层选择遮罩');
  list.innerHTML = '';
  const floors = Object.keys(save.所有地牢层数据);
  if (floors.length === 0) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['此存档中没有找到楼层数据。', '错误']);
    return;
  }
  floors.forEach((key) => {
    const button = ports.document.createElement('button');
    button.className = '菜单按钮';
    button.textContent = `第 ${key} 层`;
    button.onclick = () => selectEditorImportFloor(save, key, ports);
    list.appendChild(button);
  });
  ports.document.getElementById('关闭楼层选择按钮').onclick = ports.effects.getCloseFloorPicker(ports.actor);
  overlay.style.display = 'block';
}

export function closeEditorFloorPicker(ports) {
  const overlay = ports.document.getElementById('楼层选择遮罩');
  if (overlay) overlay.style.display = 'none';
}
