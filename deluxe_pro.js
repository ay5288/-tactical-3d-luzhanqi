// 1. 戰鬥倍速控制（1x 標準 / 2x 極速）
let gameSpeed = 1;
function toggleGameSpeed() {
  gameSpeed = gameSpeed === 1 ? 2 : 1;
  const btn = document.getElementById('speedBtn');
  if (btn) btn.innerText = gameSpeed === 2 ? "⚡ 2x" : "⚡ 1x";
  SoundFX.flip();
}

// 覆寫滑行動畫以支援 2 倍速
animatePieceSlide = function(sr, sc, tr, tc, done) {
  const m = meshes.find(x => x.userData.r === sr && x.userData.c === sc);
  if (!m) { done(); return; }
  isAnimating = true;
  const totalSteps = gameSpeed === 2 ? 5 : 10;
  const sx = (sc - 2) * 1.15, sz = (sr - 5.5) * 1.08;
  const tx = (tc - 2) * 1.15, tz = (tr - 5.5) * 1.08;
  let step = 0;
  (function slide() {
    step++;
    const t = step / totalSteps;
    m.position.set(sx + (tx - sx) * t, 0.25 + Math.sin(t * Math.PI) * 0.35, sz + (tz - sz) * t);
    if (step < totalSteps) requestAnimationFrame(slide);
    else { isAnimating = false; done(); }
  })();
};

// 2. 手機觸覺震動回饋（吃子短震、炸彈大爆炸雙重強震）
const _origHit = SoundFX.hit;
SoundFX.hit = function() {
  _origHit();
  if (navigator.vibrate) navigator.vibrate(45);
};

const _origBoom = SoundFX.boom;
SoundFX.boom = function() {
  _origBoom();
  if (navigator.vibrate) navigator.vibrate([90, 50, 140]);
};

// 3. AI 戰術提示引擎（在 3D 沙盤上用青色光柱標示最佳起點與落點）
function showBestMoveHint() {
  if (over || turn !== 'red') {
    setStatus("⏳ 目前非紅方行動回合，請稍候");
    return;
  }
  if (setupPhase) finishSetup();

  const candidates = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (!p.rev) {
        candidates.push({ type: 'flip', r, c, sc: 14, desc: `翻開第 ${r + 1} 排第 ${c + 1} 列暗棋偵察` });
      } else if (p.s === 'red') {
        validMoves(r, c).forEach(([nr, nc]) => {
          const tgt = board[nr][nc];
          let sc = (6 - nr) * 1.8;
          let desc = `調動【${p.n}】推進至 (${nr + 1}, ${nc + 1})`;
          if (tgt) {
            const f = fight(p, tgt);
            if (f === 'flag') { sc = 999; desc = `直取敵方【軍旗】奪勝！`; }
            else if (f === 'win') { sc = 60 + tgt.r * 6; desc = `用【${p.n}】消滅敵方【${tgt.n}】`; }
            else if (f === 'both') { sc = tgt.r >= 8 ? 50 : -20; desc = `與敵方【${tgt.n}】同歸於盡`; }
            else { sc = -60; }
          }
          candidates.push({ type: 'move', r, c, nr, nc, sc, desc });
        });
      }
    }
  }

  if (!candidates.length) return;
  candidates.sort((a, b) => b.sc - a.sc);
  const best = candidates[0];

  sel = best.type === 'move' ? [best.r, best.c] : null;
  sync3D();

  // 在目標格升起青色戰術指引光柱
  const tr = best.type === 'move' ? best.nr : best.r;
  const tc = best.type === 'move' ? best.nc : best.c;
  const hintBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.42, 2.5, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
  );
  hintBeam.position.set((tc - 2) * 1.15, 1.35, (tr - 5.5) * 1.08);
  hintBeam.userData.isPulse = true;
  scene.add(hintBeam);
  rings.push(hintBeam);

  SoundFX.flip();
  setStatus(`💡 戰術建議：${best.desc}`);
}
