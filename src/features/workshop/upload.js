export function validateWorkshopUploadSelection(file, title, password, ports) {
  if (!file || !title || !password) {
    ports.notifications.show('必须选择关卡文件、填写标题和设置删除密码！', '错误');
    return false;
  }
  if (!file.name.endsWith('.json')) {
    ports.notifications.show('请上传.json格式的关卡文件！', '错误');
    return false;
  }
  return true;
}

export async function processWorkshopUpload(file, fileContent, fields, ports) {
  try {
    const levelData = JSON.parse(fileContent);
    const levelGameVersion = levelData.游戏版本;
    if (!levelGameVersion) throw new Error('关卡文件缺少必需的游戏版本信息！');
    if (!levelData.isPublished) throw new Error('只能上传已发布的创意关卡文件！');

    const receivedSignature = levelData.signature;
    if (!receivedSignature) throw new Error('关卡文件缺少签名，可能已损坏或来自旧版本。');
    delete levelData.signature;
    const dataToVerifyString = JSON.stringify(levelData);
    const expectedSignature = await ports.security.sign(dataToVerifyString);
    if (receivedSignature !== expectedSignature) {
      throw new Error('关卡文件签名验证失败，可能已被篡改！');
    }

    const encodedFileName = ports.sharing.encode(file.name);
    const newSafeFile = ports.files.create([fileContent], encodedFileName, {
      type: file.type,
      lastModified: file.lastModified,
    });
    ports.notifications.show('开始上传创意关卡', '信息');

    await ports.workshop.upload(newSafeFile, {
      title: fields.title,
      author: fields.author,
      tags: fields.tags,
      version: levelGameVersion,
      password: fields.password,
    });

    ports.notifications.show('关卡上传成功！', '成功');
    ports.form.clear();
    ports.workshop.refresh();
  } catch (error) {
    ports.console.error('上传验证失败:', error);
    ports.notifications.show('上传失败: ' + error.message, '错误');
  }
}
