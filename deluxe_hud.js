// 1. 一鍵視角平滑歸位
function resetCameraView() {
  angle = 0;
  dist = 15.8;
  if (camera) {
    camera.position.set(0, dist * 0.92, dist);
    camera.lookAt(0, 0, 0);
  }
  SoundFX.flip();
}

// 2. 增強版：為選中棋子加上「3D 黃金全息雷射光柱」並同步觸發榮耀結算視窗
const _origSync3D = sync3D;
sync3D = function() {
  _origSync3D();
  if (sel && board[sel[0]] && board[sel[0]][sel[1]]) {
    const wx = (sel[1] - 2) * 1.15;
    const wz = (sel[0] - 5.5) * 1.08;
    const beamGeo = new THREE.CylinderGeometry(0.32, 0.45, 2.2, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24, transparent: true, opacity: 0.24, side: THREE.DoubleSide
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(wx, 1.25, wz);
    scene.add(beam);
    rings.push(beam);
  }
};

// 3. 監聽勝負狀態，自動彈出「榮耀戰報結算大卡」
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
    }, 900);
  }
};
