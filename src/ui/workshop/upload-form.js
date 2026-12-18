/** Own upload-form element lookup with a live document getter. */
export function createWorkshopUploadElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
  };
}

export function submitWorkshopUpload(ports) {
  const fileInput = ports.getElementById('关卡文件输入');
  const titleInput = ports.getElementById('关卡标题输入');
  const authorInput = ports.getElementById('关卡作者输入');
  const tagsInput = ports.getElementById('关卡标签输入');
  const passwordInput = ports.getElementById('关卡上传密码输入');

  const originalFile = fileInput.files[0];
  const title = ports.sanitize(titleInput.value);
  const author = ports.sanitize(authorInput.value);
  const tags = tagsInput.value
    .split(',')
    .map((tag) => ports.sanitize(tag.trim()))
    .filter(Boolean);
  const password = passwordInput.value;

  if (!ports.validate(originalFile, title, password)) return;

  const reader = ports.createFileReader();
  reader.onload = async (event) => {
    await ports.process(originalFile, event.target.result, { title, author, tags, password }, () => {
      fileInput.value = '';
      titleInput.value = '';
      authorInput.value = '';
      tagsInput.value = '';
      passwordInput.value = '';
    });
  };
  reader.onerror = () => ports.showReadError();
  reader.readAsText(originalFile);
}
