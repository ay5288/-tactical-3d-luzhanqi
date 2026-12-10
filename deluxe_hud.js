// 1. 智慧自適應黃金視角（自動依手機直屏/橫屏調整最佳俯角與距離）
function resetCameraView() {
  const isPortrait = window.innerHeight > window.innerWidth;
  angle = 0;
  dist = isPortrait ? 18.2 : 13.8;
  if (camera) {
    camera.position.set(0, dist * 0.94, dist * 0.88);
    camera.lookAt(0, 0, 0.3);
  }
  if (typeof SoundFX !== 'undefined') SoundFX.flip();
}

// 2. 戰場漂浮火星餘燼粒子系統（讓 3D 沙盤與後方烽火背景產生前後景深）
let hudEmbers = null, hudTick = 0;
function initHudAtmosphere() {
  if (!scene || hudEmbers) return;
  const count = 65;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 18;
    pos[i * 3 + 1] = Math.random() * 9;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 18;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  hudEmbers = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ color: 0xfb923c, size: 0.16, transparent: true, opacity: 0.85 })
  );
  scene.add(hudEmbers);
  resetCameraView();
}

// 3. 增強版 3D 選中特效：雙層黃金全息光柱 ＋ 地面光雕波紋
const _origSync3D = sync3D;
sync3D = function() {
  if (!hudEmbers) initHudAtmosphere();
  _origSync3D();
  if (sel && board[sel[0]] && board[sel[0]][sel[1]]) {
    const wx = (sel[1] - 2) * 1.15;
    const wz = (sel[0] - 5.5) * 1.08;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.44, 2.4, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.26, side: THREE.DoubleSide })
    );
    beam.position.set(wx, 1.35, wz);
    beam.userData.isPulse = true;
    scene.add(beam);
    rings.push(beam);
  }
  rings.forEach(r => { r.userData.isPulse = true; });
};

// 4. 獨立視覺呼吸動畫迴圈（驅動火星上升與金色光環脈動）
(function hudVisualLoop() {
  requestAnimationFrame(hudVisualLoop);
  hudTick += 0.05;
  if (hudEmbers) {
    const arr = hudEmbers.geometry.attributes.position.array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] += 0.022;
      arr[i] += Math.sin(hudTick + i) * 0.004;
      if (arr[i + 1] > 9) arr[i + 1] = 0;
    }
    hudEmbers.geometry.attributes.position.needsUpdate = true;
  }
  if (typeof rings !== 'undefined') {
    const scalePulse = 1 + Math.sin(hudTick * 1.6) * 0.08;
    rings.forEach(r => {
      if (r.userData && r.userData.isPulse) {
        r.scale.set(scalePulse, 1, scalePulse);
      }
    });
  }
})();

// 5. 監聽勝負狀態，自動彈出「榮耀戰報結算大卡」
const _origSetStatus = setStatus;
setStatus = function(txt) {
  _origSetStatus(txt);
  if (over && (txt.includes('勝利') || txt.includes('獲勝'))) {
    const isWin = txt.includes('紅方') || txt.includes('恭喜') || txt.includes('AI 託管奪旗');
    setTimeout(() => {
      document.getElementById('resultIcon').innerText = isWin ? '🏆' : '💀';
      document.getElementById('resultTitle').innerText = isWin ? '戰役大捷・榮耀晉升！' : '惜敗撤退・重整旗鼓';
      document.getElementById('resultDesc').innerText =
        `${txt}\n\n本局累計戰損：${deadLog.length ? deadLog.join('、') : '無'}\n目前軍階累計勝場：【${wins} 勝】`;
      document.getElementById('resultModal').style.display = 'flex';
    }, 850);
  }
};
