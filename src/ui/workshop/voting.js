export function incrementVoteCount(document, operationType) {
  const countElement = document.getElementById(operationType === 'likes' ? '详情_赞' : '详情_踩');
  const [icon, oldCountValue] = countElement.textContent.split(' ');
  countElement.textContent = `${icon} ${parseInt(oldCountValue) + 1}`;
}
