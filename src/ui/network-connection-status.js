export function updateNetworkConnectionIndicator(document, text, display) {
  if (document.getElementById('联机状态指示器')) {
    if (display !== undefined) {
      document.getElementById('联机状态指示器').style.display = display;
    }
    document.getElementById('联机状态文本').textContent = text;
  }
}
