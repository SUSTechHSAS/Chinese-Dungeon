export async function deleteWorkshopLevel(levelId, ports) {
  const password = ports.prompt('请输入你上传时设置的删除密码：');
  if (password === null) return;
  if (password.trim() === '') {
    ports.notifications.show('密码不能为空！', '错误');
    return;
  }

  try {
    ports.notifications.show('正在验证密码...', '信息');
    const { data: fileUrl, error: rpcError } = await ports.workshop.rpc('verify_level_password_and_get_url', {
      level_id_to_check: levelId,
      password_to_check: password,
    });

    if (rpcError) throw rpcError;

    if (fileUrl === 'LEVEL_NOT_FOUND' || fileUrl === 'PASSWORD_INCORRECT' || !fileUrl) {
      ports.notifications.show('删除失败：密码错误或关卡不存在。', '错误');
      return;
    }

    ports.notifications.show('正在从存储中删除文件...', '信息');
    const filePath = fileUrl.split('/levels/')[1];
    const { error: storageError } = await ports.workshop.removeStorageFile(filePath);

    if (storageError) {
      ports.console.error('存储文件删除失败:', storageError);
      throw new Error('存储文件删除失败: ' + storageError.message);
    }

    ports.notifications.show('正在删除数据库记录...', '信息');
    const { error: dbError } = await ports.workshop.deleteLevelRecord(levelId);

    if (dbError) throw dbError;

    ports.notifications.show('关卡已成功删除！', '成功');
    ports.details.hide();
    ports.workshop.refresh();
  } catch (error) {
    ports.console.error('删除关卡时出错:', error);
    ports.notifications.show('删除关卡时出错: ' + error.message, '错误');
  }
}
