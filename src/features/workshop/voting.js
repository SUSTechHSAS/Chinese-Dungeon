export async function voteWorkshopLevel(levelId, operationType, ports) {
  const voteKey = `voted_${levelId}`;
  if (ports.storage.getItem(voteKey)) {
    ports.notifications.show('你已经对这个关卡投过票了！', '警告');
    return;
  }

  try {
    const rpcName = operationType === 'likes' ? 'increment_likes' : 'increment_dislikes';
    const { error } = await ports.workshop.rpc(rpcName, {
      level_id_to_increment: levelId,
    });

    if (error) throw error;

    ports.storage.setItem(voteKey, 'true');
    ports.notifications.show('投票成功！', '成功');

    ports.incrementVoteCount(operationType);
  } catch (error) {
    ports.console.error('投票失败:', error);
    ports.notifications.show('投票失败: ' + error.message, '错误');
  }
}
