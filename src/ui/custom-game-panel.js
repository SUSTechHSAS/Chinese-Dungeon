/**
 * Own the custom-game setup panel over explicit UI ports.
 * Runtime state and legacy rule lookup are supplied by the application adapter.
 */
export function showCustomGamePanel(ports) {
  const document = ports.document;
  const overlay = document.getElementById('自定义游戏遮罩');
  const settings = () => ports.customSettings;

  document.getElementById('预设_休闲').onclick = () => ports.applyDifficultyPreset('休闲');
  document.getElementById('预设_标准').onclick = () => ports.applyDifficultyPreset('标准');
  document.getElementById('预设_挑战').onclick = () => ports.applyDifficultyPreset('挑战');
  document.getElementById('预设_极限').onclick = () => ports.applyDifficultyPreset('极限');

  document.getElementById('设置_开启怪物等级').classList.toggle('active', settings().开启怪物等级);
  document.getElementById('设置_开启药水增益怪物').classList.toggle('active', settings().开启药水增益怪物);
  document.getElementById('设置_开启巡逻怪物').classList.toggle('active', settings().开启巡逻怪物);
  document.getElementById('设置_开启红蓝砖块谜题').classList.toggle('active', settings().开启红蓝砖块谜题);
  document.getElementById('设置_开启Boss战').classList.toggle('active', settings().开启Boss战);
  document.getElementById('设置_天气系统').value = settings().天气系统;
  document.getElementById('设置_陷阱密度').value = settings().陷阱密度;
  document.getElementById('设置_开启升级奖励').classList.toggle('active', settings().开启升级奖励);
  document.getElementById('设置_禁用传送菜单').classList.toggle('active', settings().禁用传送菜单);
  document.getElementById('设置_极限模式').classList.toggle('active', settings().极限模式);
  document.getElementById('设置_洞穴随机重生').classList.toggle('active', settings().洞穴随机重生);

  const dungeonSizeSlider = document.getElementById('设置_地牢初始大小');
  const dungeonSizeValue = document.getElementById('值_地牢初始大小');
  dungeonSizeSlider.value = settings().地牢初始大小;
  dungeonSizeValue.textContent = settings().地牢初始大小;
  dungeonSizeSlider.oninput = function () {
    dungeonSizeValue.textContent = ports.thisValue(this).value;
  };

  const roomCountSlider = document.getElementById('设置_初始房间数量');
  const roomCountValue = document.getElementById('值_初始房间数量');
  roomCountSlider.max = 30;

  if (ports.generationMode === 'maze') {
    roomCountSlider.max = 31;
    roomCountSlider.value = 31;
    roomCountValue.textContent = '不限制';
  } else {
    roomCountSlider.value = settings().初始房间数量;
    roomCountValue.textContent = settings().初始房间数量;
  }

  roomCountSlider.oninput = function () {
    if (ports.generationMode === 'maze' && parseInt(ports.thisValue(this).value) === 31) {
      roomCountValue.textContent = '不限制';
    } else {
      roomCountValue.textContent = ports.thisValue(this).value;
    }
  };

  const dropRateSlider = document.getElementById('设置_物品掉落率');
  const dropRateValue = document.getElementById('值_物品掉落率');
  dropRateSlider.value = settings().物品掉落率 * 100;
  dropRateValue.textContent = `${dropRateSlider.value}%`;
  dropRateSlider.oninput = function () {
    dropRateValue.textContent = `${ports.thisValue(this).value}%`;
  };

  const caveOpennessSlider = document.getElementById('设置_洞穴开阔度');
  const caveOpennessValue = document.getElementById('值_洞穴开阔度');
  caveOpennessSlider.value = settings().洞穴开阔度;
  caveOpennessValue.textContent = `${caveOpennessSlider.value}%`;
  caveOpennessSlider.oninput = function () {
    caveOpennessValue.textContent = `${ports.thisValue(this).value}%`;
  };

  const deadEndSlider = document.getElementById('设置_剔除死胡同');
  const deadEndValue = document.getElementById('值_剔除死胡同');
  deadEndSlider.value = settings().剔除死胡同 * 100;
  deadEndValue.textContent = `${deadEndSlider.value}%`;
  deadEndSlider.oninput = function () {
    deadEndValue.textContent = `${ports.thisValue(this).value}%`;
  };

  document.getElementById('选项_地牢大小').style.display = 'flex';
  document.getElementById('选项_房间数量').style.display = 'flex';
  document.getElementById('选项_红蓝谜题').style.display = 'flex';
  document.getElementById('选项_洞穴开阔度').style.display = 'none';
  document.getElementById('选项_剔除死胡同').style.display = 'none';
  document.getElementById('选项_洞穴随机重生').style.display = 'none';

  if (ports.generationMode === 'cave') {
    document.getElementById('选项_房间数量').style.display = 'none';
    document.getElementById('选项_红蓝谜题').style.display = 'none';
    document.getElementById('选项_洞穴开阔度').style.display = 'flex';
    document.getElementById('选项_洞穴随机重生').style.display = 'flex';
  } else if (ports.generationMode === 'maze') {
    document.getElementById('选项_剔除死胡同').style.display = 'flex';
    document.getElementById('选项_洞穴随机重生').style.display = 'flex';
  }

  document.getElementById('返回游戏模式选择按钮_自定义').onclick = () => {
    ports.hideCustomGame(ports.getShowModeSelection());
  };

  document.getElementById('继续至职业选择按钮').onclick = () => {
    settings().开启怪物等级 = document.getElementById('设置_开启怪物等级').classList.contains('active');
    settings().开启药水增益怪物 = document
      .getElementById('设置_开启药水增益怪物')
      .classList.contains('active');
    settings().开启巡逻怪物 = document.getElementById('设置_开启巡逻怪物').classList.contains('active');
    settings().开启红蓝砖块谜题 = document
      .getElementById('设置_开启红蓝砖块谜题')
      .classList.contains('active');
    settings().开启Boss战 = document.getElementById('设置_开启Boss战').classList.contains('active');
    settings().天气系统 = document.getElementById('设置_天气系统').value;
    settings().陷阱密度 = document.getElementById('设置_陷阱密度').value;
    settings().开启升级奖励 = document.getElementById('设置_开启升级奖励').classList.contains('active');
    settings().物品掉落率 = parseInt(dropRateSlider.value) / 100;
    settings().地牢初始大小 = parseInt(dungeonSizeSlider.value);

    const rawRoomValue = parseInt(roomCountSlider.value);
    settings().初始房间数量 = ports.generationMode === 'maze' && rawRoomValue === 31 ? 999 : rawRoomValue;

    settings().洞穴开阔度 = parseInt(caveOpennessSlider.value);
    settings().剔除死胡同 = parseInt(deadEndSlider.value) / 100;
    settings().禁用传送菜单 = document.getElementById('设置_禁用传送菜单').classList.contains('active');
    settings().极限模式 = document.getElementById('设置_极限模式').classList.contains('active');
    settings().洞穴随机重生 = document.getElementById('设置_洞穴随机重生').classList.contains('active');
    ports.hideCustomGame(ports.getShowProfessionSelection());
  };

  [
    '设置_开启怪物等级',
    '设置_开启药水增益怪物',
    '设置_开启巡逻怪物',
    '设置_开启红蓝砖块谜题',
    '设置_开启Boss战',
    '设置_禁用传送菜单',
    '设置_极限模式',
    '设置_洞穴随机重生',
    '设置_开启升级奖励',
  ].forEach((id) => {
    const element = document.getElementById(id);
    if (element)
      element.onclick = function () {
        ports.thisValue(this).classList.toggle('active');
      };
  });

  overlay.style.display = 'flex';
}

export function hideCustomGamePanel(ports, callback) {
  const overlay = ports.document.getElementById('自定义游戏遮罩');
  overlay.style.display = 'none';
  if (typeof callback === 'function') callback();
}
