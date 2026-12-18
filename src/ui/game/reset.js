export function clearResetGameViews(ports) {
  Object.keys(ports.game.胜利条件提示元素组).forEach((键) => {
    if (ports.game.胜利条件提示元素组[键]) {
      ports.game.胜利条件提示元素组[键].销毁();
      ports.game.胜利条件提示元素组[键] = null;
    }
  });

  ports.document.getElementById('背包物品栏').innerHTML = '';
  ports.document.querySelectorAll('.装备槽').forEach((槽) => (槽.innerHTML = ''));
  ports.document.getElementById('logContent').innerHTML = ''; // 清空日志面板内容
}
export function refreshResetCounters(ports) {
  ports.data.怪物追踪提示.更新({ 内容: `追踪怪物：0` });
  ports.data.击杀提示.更新({ 内容: `已击杀怪物：0` });
}
