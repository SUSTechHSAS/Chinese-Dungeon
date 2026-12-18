/** Browser download and file-picker effects for the legacy save-file workflow. */
export function createSaveFilePickerElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
  };
}

export function downloadSaveFile(存档字符串, ports) {
  const 数据块 = new ports.Blob([存档字符串], { type: 'application/json' });
  const 下载链接 = ports.URL.createObjectURL(数据块);
  const 链接元素 = ports.document.createElement('a');
  链接元素.href = 下载链接;

  const 时间戳 = ports.getISOString().replace(/[:.]/g, '-');
  链接元素.download = `中文地牢存档_${时间戳}.json`;
  ports.document.body.appendChild(链接元素);
  链接元素.click();
  ports.document.body.removeChild(链接元素);
  ports.URL.revokeObjectURL(下载链接);
}

export function bindSaveFilePicker(button, ports) {
  ports.on(button, 'click', () => {
    const 文件输入控件 = ports.getElementById('存档文件输入');
    文件输入控件.value = '';

    文件输入控件.onchange = (事件) => {
      const 选择的文件 = 事件.target.files[0];
      if (!选择的文件) return;

      if (!选择的文件.name.toLowerCase().endsWith('.json')) {
        ports.notify('请选择有效的 JSON 存档文件！', '错误');
        return;
      }

      const 文件阅读器 = ports.createFileReader();
      文件阅读器.onload = (读取事件) => {
        const 存档字符串 = 读取事件.target.result;
        ports.importSave(存档字符串);
      };
      文件阅读器.onerror = () => ports.notify('读取存档文件失败！', '错误');
      文件阅读器.readAsText(选择的文件);

      文件输入控件.onchange = null;
    };

    文件输入控件.click();
  });
}
