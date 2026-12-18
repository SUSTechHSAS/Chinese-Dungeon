/** Apply the guardian's status-immunity rule before delegating to its base entity. */
export function receiveThroneGuardianStatus(monster, status, receiveBaseStatus) {
  const immuneStatuses = ['冻结', '魅惑', '缓慢', '中毒', '恐惧', '牵制', '眩晕'];
  if (immuneStatuses.includes(status.类型)) {
    status.移除状态();
    return false;
  }
  return Reflect.apply(receiveBaseStatus, monster, [status]);
}
