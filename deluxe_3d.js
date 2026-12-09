function start3D(retry = 0) {
  if (typeof THREE === 'undefined') {
    if (retry < 15) { setTimeout(() => start3D(retry + 1), 300); return; }
    setStatus("⚠️ 3D 引擎載入逾時，請按重新整理"); return;
  }
  updateRankUI();
  const box = document.getElementById('canvasBox');
  const w = box.clientWidth || window.innerWidth, h = box.clientHeight || (window.innerHeight - 140);

  scene = new THREE.Scene(); scene.background = null;
  camera = new THREE.PerspectiveCamera(45, w/h, 0.1, 150);
  const updateCam = () => { camera.position.set(Math.sin(angle)*dist, dist*0.92, Math.cos(angle)*dist); camera.lookAt(0,0,0); };
  updateCam();

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0); renderer.setSize(w, h);
  box.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffedd5, 1.05));
  const dl = new THREE.DirectionalLight(0xffffff, 0.95); dl.position.set(6, 18, 10); scene.add(dl);

  const base = new THREE.Mesh(new THREE.BoxGeometry(6.7, 0.45, 14.1), new THREE.MeshStandardMaterial({ color: 0x2f3b2c, roughness: 0.4, metalness: 0.4 }));
  base.position.y = -0.26; scene.add(base);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 });
  [1, 5, 6, 10].forEach(rr => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.04, 0.14), railMat);
    bar.position.set(0, 0.02, (rr-5.5)*1.08); scene.add(bar);
  });
  [0, 4].forEach(cc => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 10.0), railMat);
    bar.position.set((cc-2)*1.15, 0.02, 0); scene.add(bar);
  });

  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) {
    const camp = CAMPS.has(`${r}-${c}`), hq = HQS.has(`${r}-${c}`);
    const tile = new THREE.Mesh(
      camp ? new THREE.CylinderGeometry(0.45,0.45,0.08,24) : new THREE.BoxGeometry(0.95,0.08,0.85),
      new THREE.MeshStandardMaterial({ color: camp ? 0x16a34a : (hq ? 0xdc2626 : 0x475569), metalness: 0.25 })
    );
    tile.position.set((c-2)*1.15, 0, (r-5.5)*1.08); tile.userData = {r, c}; scene.add(tile);
  }

  raycaster = new THREE.Raycaster(); mouse = new THREE.Vector2();
  const dom = renderer.domElement; dom.style.touchAction = 'none';
  let pinchDist = 0;
  dom.addEventListener('touchstart', e => {
    if (e.touches.length === 2) { drag = true; pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }
    else if (e.touches.length === 1) { drag = false; prev = { x: e.touches[0].clientX }; }
  }, { passive: false });
  dom.addEventListener('touchmove', e => {
    e.preventDefault();
    if (e.touches.length === 2) {
      const nd = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (pinchDist > 0) { dist = Math.max(8, Math.min(24, dist - (nd - pinchDist) * 0.045)); updateCam(); }
      pinchDist = nd;
    } else if (e.touches.length === 1) {
      const dx = e.touches[0].clientX - prev.x;
      if (Math.abs(dx) > 5) drag = true;
      angle -= dx * 0.01; updateCam(); prev = { x: e.touches[0].clientX };
    }
  }, { passive: false });
  dom.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') { drag = false; prev = { x: e.clientX }; } });
  dom.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' && e.buttons === 1) { const dx = e.clientX - prev.x; if (Math.abs(dx) > 4) drag = true; angle -= dx * 0.008; updateCam(); prev = { x: e.clientX }; } });
  dom.addEventListener('pointerup', e => { if (!drag) onBoardClick(e); });
  dom.addEventListener('wheel', e => { dist = Math.max(8, Math.min(24, dist + e.deltaY * 0.01)); updateCam(); });
  window.addEventListener('resize', () => { const nw=box.clientWidth, nh=box.clientHeight; camera.aspect=nw/nh; camera.updateProjectionMatrix(); renderer.setSize(nw,nh); });

  initBoard(); sync3D();

  (function loop(){
    requestAnimationFrame(loop);
    if (shakeTime > 0) {
      shakeTime--;
      camera.position.x += (Math.random() - 0.5) * 0.25;
      camera.position.y += (Math.random() - 0.5) * 0.25;
    } else updateCam();
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.position.x += p.userData.vx; p.position.y += p.userData.vy; p.position.z += p.userData.vz;
      p.userData.vy -= 0.012; p.userData.life--;
      if (p.userData.life <= 0) { scene.remove(p); particles.splice(i, 1); }
    }
    renderer.render(scene, camera);
  })();
}

let coachAudioCtx = null;
let lastVoiceBuffer = null;

function playDecodedBuffer(buf) {
  if (!buf || !coachAudioCtx) return;
  if (coachAudioCtx.state === 'suspended') coachAudioCtx.resume();
  const src = coachAudioCtx.createBufferSource();
  src.buffer = buf;
  src.connect(coachAudioCtx.destination);
  src.start(0);
}

function replayCoachVoice() {
  if (lastVoiceBuffer) playDecodedBuffer(lastVoiceBuffer);
}

async function askCoach() {
  const out = document.getElementById('coachOutput');
  out.innerText = "📡 參謀長正在掃描 3D 沙盤兵力與鐵路防線...";

  // 在手指點擊按鈕的瞬間建立並喚醒 Web Audio API（與爆破音效完全相同的暢通通道）
  if (!coachAudioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) coachAudioCtx = new AC();
  }
  if (coachAudioCtx && coachAudioCtx.state === 'suspended') {
    await coachAudioCtx.resume();
  }

  try {
    let red = [], blue = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c] && board[r][c].rev) {
          (board[r][c].s === 'red' ? red : blue).push(`${board[r][c].n}(${r+1},${c+1})`);
        }
      }
    }

    const res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        board_summary: `模式:${currentMode}｜紅軍:${red.join('、') || '無'}｜藍軍:${blue.join('、') || '無'}`
      })
    });

    if (!res.ok) {
      out.innerText = `⚠️ 參謀長連線異常 (${res.status})，請稍後再試`;
      return;
    }

    const data = await res.json();
    out.innerHTML = data.advice + (data.audio_url ? ` <button onclick="replayCoachVoice()" style="margin-left:8px; padding:2px 8px; background:#0284c7; color:#fff; border-radius:6px; font-size:12px;">🔊 重聽語音</button>` : "");

    if (data.audio_url && coachAudioCtx) {
      const mp3Res = await fetch(data.audio_url);
      const arrayBuf = await mp3Res.arrayBuffer();
      lastVoiceBuffer = await coachAudioCtx.decodeAudioData(arrayBuf);
      playDecodedBuffer(lastVoiceBuffer);
    }
  } catch (err) {
    out.innerText = "⚠️ 戰術副官請求失敗：" + err.message;
  }
}

window.addEventListener('load', () => start3D(0));

