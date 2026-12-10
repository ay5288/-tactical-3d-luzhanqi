function start3D(retry = 0) {
  if (typeof THREE === 'undefined') {
    if (retry < 15) { setTimeout(() => start3D(retry + 1), 300); return; }
    setStatus("⚠️ 3D 引擎載入逾時，請重新整理"); return;
  }
  updateRankUI();
  const box = document.getElementById('canvasBox');
  const w = box.clientWidth || window.innerWidth, h = box.clientHeight || (window.innerHeight - 140);
  scene = new THREE.Scene(); scene.background = null;
  camera = new THREE.PerspectiveCamera(45, w/h, 0.1, 150);
  const updateCam = () => { camera.position.set(Math.sin(angle)*dist, dist*0.92, Math.cos(angle)*dist); camera.lookAt(0,0,0); };
  updateCam();
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0); renderer.setSize(w, h); box.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0xffffff, 1.15));
  const dl1 = new THREE.DirectionalLight(0xfffbeb, 0.85); dl1.position.set(8, 20, 12); scene.add(dl1);
  const dl2 = new THREE.DirectionalLight(0xe0f2fe, 0.55); dl2.position.set(-8, 16, -12); scene.add(dl2);


const baseOuter = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.42, 14.5), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.35, metalness: 0.55 }));
baseOuter.position.y = -0.32; scene.add(baseOuter);
const baseInner = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.22, 13.9), new THREE.MeshStandardMaterial({ color: 0x4d6b47, roughness: 0.45, metalness: 0.2 }));

  baseInner.position.y = -0.12; scene.add(baseInner);

  [[-3.35,-7.05],[3.35,-7.05],[-3.35,7.05],[3.35,7.05]].forEach(([tx, tz]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.75, 6), new THREE.MeshStandardMaterial({ color: 0x44403c, metalness: 0.8 }));
    tower.position.set(tx, 0.15, tz);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: tz < 0 ? 0x38bdf8 : 0xf59e0b }));
    beacon.position.set(tx, 0.58, tz); scene.add(tower, beacon);
  });

  const railMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.85, roughness: 0.15 });
  [1, 5, 6, 10].forEach(rr => { const b = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.05, 0.16), railMat); b.position.set(0, 0.02, (rr-5.5)*1.08); scene.add(b); });
  [0, 4].forEach(cc => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 10.0), railMat); b.position.set((cc-2)*1.15, 0.02, 0); scene.add(b); });

  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) {
    const camp = CAMPS.has(`${r}-${c}`), hq = HQS.has(`${r}-${c}`), wx = (c-2)*1.15, wz = (r-5.5)*1.08;
    const tile = new THREE.Mesh(camp ? new THREE.CylinderGeometry(0.46,0.5,0.09,16) : new THREE.BoxGeometry(0.92,0.07,0.82), new THREE.MeshStandardMaterial({ color: camp?0x22c55e:(hq?0xef4444:0x94a3b8), metalness: 0.2 }));

    tile.position.set(wx, 0, wz); tile.userData = {r, c}; scene.add(tile);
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
      if (Math.abs(dx) > 5) drag = true; angle -= dx * 0.01; updateCam(); prev = { x: e.touches[0].clientX };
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
    if (shakeTime > 0) { shakeTime--; camera.position.x += (Math.random()-0.5)*0.25; camera.position.y += (Math.random()-0.5)*0.25; } else updateCam();
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.position.x += p.userData.vx; p.position.y += p.userData.vy; p.position.z += p.userData.vz;
      p.userData.vy -= 0.012; p.userData.life--;
      if (p.userData.life <= 0) { scene.remove(p); particles.splice(i, 1); }
    }
    renderer.render(scene, camera);
  })();
}

let coachAudioCtx = null, lastVoiceBuffer = null, lastAdviceText = "";

function unlockIosAudio() {
  if (!coachAudioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) coachAudioCtx = new AC();
  }
  if (!coachAudioCtx) return;
  if (coachAudioCtx.state === 'suspended') coachAudioCtx.resume();
  // 關鍵：在點擊瞬間播放 0.05 秒無聲緩衝區，徹底鎖定開啟手機硬體音訊通道
  const emptyBuf = coachAudioCtx.createBuffer(1, 1, 22050);
  const src = coachAudioCtx.createBufferSource();
  src.buffer = emptyBuf;
  src.connect(coachAudioCtx.destination);
  src.start(0);
}

async function playDecodedBuffer(buf) {
  if (!buf || !coachAudioCtx) return;
  if (coachAudioCtx.state === 'suspended') await coachAudioCtx.resume();
  const src = coachAudioCtx.createBufferSource();
  src.buffer = buf;
  src.connect(coachAudioCtx.destination);
  src.start(0);
}

function replayCoachVoice() {
  unlockIosAudio();
  if (lastVoiceBuffer) {
    playDecodedBuffer(lastVoiceBuffer);
  } else if (lastAdviceText && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(lastAdviceText);
    u.lang = 'zh-TW'; u.rate = 1.02;
    window.speechSynthesis.speak(u);
  }
}

async function askCoach() {
  const out = document.getElementById('coachOutput');
  out.innerText = "📡 參謀長正在掃描 3D 沙盤兵力與鐵路防線...";
  unlockIosAudio();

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

    const data = await res.json();
    lastAdviceText = data.advice.replace(/[#*【】🎖️💥🏆]/g, '');
    out.innerHTML = data.advice + ` <button onclick="replayCoachVoice()" style="margin-left:8px; padding:3px 10px; background:#0284c7; color:#fff; border-radius:6px; font-size:12px;">🔊 播放語音</button>`;

    if (data.audio_url && coachAudioCtx) {
      const mp3Res = await fetch(data.audio_url);
      lastVoiceBuffer = await coachAudioCtx.decodeAudioData(await mp3Res.arrayBuffer());
      await playDecodedBuffer(lastVoiceBuffer);
    } else if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(lastAdviceText);
      u.lang = 'zh-TW'; u.rate = 1.02;
      window.speechSynthesis.speak(u);
    }
  } catch (err) {
    out.innerText = "⚠️ 戰術副官請求失敗：" + err.message;
  }
}

window.addEventListener('load', () => start3D(0));
