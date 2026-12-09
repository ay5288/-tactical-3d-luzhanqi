let scene, camera, renderer, raycaster, mouse, meshes = [], rings = [], drag = false, prev = {x:0}, angle = 0, dist = 15.5;

function makeTex(txt, bg, bd) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0,0,256,192);
  ctx.strokeStyle = bd; ctx.lineWidth = 14; ctx.strokeRect(10,10,236,172);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 76px "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 128, 98);
  return new THREE.CanvasTexture(cv);
}

function sync3D() {
  meshes.forEach(m => scene.remove(m)); meshes = [];
  rings.forEach(m => scene.remove(m)); rings = [];
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) {
    const p = board[r][c]; if (!p) continue;
    const tex = !p.rev ? makeTex('軍','#334155','#94a3b8') : (p.s==='red' ? makeTex(p.n,'#b91c1c','#fcd34d') : makeTex(p.n,'#1d4ed8','#7dd3fc'));
    const side = new THREE.MeshStandardMaterial({color: !p.rev ? 0x1e293b : (p.s==='red' ? 0x7f1d1d : 0x1e3a8a)});
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.72), [side,side,new THREE.MeshStandardMaterial({map:tex}),side,side,side]);
    const isSel = sel && sel[0]===r && sel[1]===c;
    mesh.position.set((c-2)*1.15, isSel ? 0.44 : 0.18, (r-5.5)*1.08);
    mesh.userData = {r, c}; scene.add(mesh); meshes.push(mesh);
  }
  if (sel) validMoves(sel[0], sel[1]).forEach(([mr, mc]) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.43, 24), new THREE.MeshBasicMaterial({color: 0xfbbf24, side: THREE.DoubleSide}));
    ring.rotation.x = -Math.PI/2; ring.position.set((mc-2)*1.15, 0.06, (mr-5.5)*1.08);
    ring.userData = {r: mr, c: mc}; scene.add(ring); rings.push(ring);
  });
}

function onBoardClick(e) {
  if (over || turn !== 'red') return;
  const rect = renderer.domElement.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left)/rect.width)*2 - 1;
  mouse.y = -((e.clientY - rect.top)/rect.height)*2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const hit = raycaster.intersectObjects(scene.children).find(h => h.object.userData && typeof h.object.userData.r === 'number');
  if (!hit) return;
  const {r, c} = hit.object.userData, cp = board[r][c];
  if (sel && validMoves(sel[0], sel[1]).some(([vr,vc]) => vr===r && vc===c)) {
    const sr = sel[0], sc = sel[1], att = board[sr][sc], def = board[r][c];
    sel = null; board[sr][sc] = null;
    if (!def) { board[r][c] = att; SoundFX.move(); setStatus(`🔴 紅方移動【${att.n}】，藍方思考中...`); }
    else {
      const f = fight(att, def);
      if (f==='flag') { board[r][c]=att; over=true; SoundFX.win(); setStatus("🏆 恭喜指揮官奪取藍方軍旗，獲得最終勝利！"); sync3D(); return; }
      else if (f==='win') { board[r][c]=att; SoundFX.hit(); setStatus(`⚔️ 紅方【${att.n}】擊敗藍方【${def.n}】！`); }
      else if (f==='both') { board[r][c]=null; SoundFX.boom(); setStatus(`💥 紅方【${att.n}】與藍方【${def.n}】同歸於盡！`); }
      else { board[r][c]=def; SoundFX.hit(); setStatus(`⚠️ 紅方【${att.n}】不敵藍方【${def.n}】陣亡！`); }
    }
    turn = 'blue'; sync3D(); setTimeout(aiStep, 600); return;
  }
  if (cp && !cp.rev) {
    cp.rev = true; sel = null; SoundFX.flip();
    setStatus(`🔴 翻開了【${cp.s==='red'?'紅方':'藍方'}${cp.n}】，藍方思考中...`);
    turn = 'blue'; sync3D(); setTimeout(aiStep, 600);
  } else if (cp && cp.rev && cp.s === 'red') {
    sel = [r, c]; SoundFX.move(); setStatus(`🔴 選中【${cp.n}】，請點擊金色光環移動或攻擊`); sync3D();
  }
}

function resetGame3D() { initBoard(); sync3D(); setStatus("🔴 戰局已重置！點擊任一暗棋開始戰鬥"); }

function start3D(retry = 0) {
  if (typeof THREE === 'undefined') {
    if (retry < 15) { setTimeout(() => start3D(retry + 1), 300); return; }
    setStatus("⚠️ 3D 引擎載入逾時，請按重新整理"); return;
  }
  const box = document.getElementById('canvasBox');
  const w = box.clientWidth || window.innerWidth, h = box.clientHeight || (window.innerHeight - 160);

  // 1. 清晰明亮的「烽火暮光戰場天空」漸層貼圖
  const skyCv = document.createElement('canvas');
  skyCv.width = 256; skyCv.height = 256;
  const sctx = skyCv.getContext('2d');
  const grad = sctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1e293b'); // 高空戰術深藍
  grad.addColorStop(0.55, '#4a3525'); // 硝煙戰場棕金
  grad.addColorStop(0.85, '#9a3412'); // 地平線烽火橘紅
  grad.addColorStop(1.0, '#292524');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 256);

  scene = new THREE.Scene();
  scene.background = new THREE.CanvasTexture(skyCv);

  camera = new THREE.PerspectiveCamera(45, w/h, 0.1, 150);
  const updateCam = () => {
    camera.position.set(Math.sin(angle) * dist, dist * 0.92, Math.cos(angle) * dist);
    camera.lookAt(0, 0, 0);
  };
  updateCam();

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(w, h);
  box.appendChild(renderer.domElement);

  // 2. 明亮戰場光影
  scene.add(new THREE.AmbientLight(0xffedd5, 0.95));
  const fireLight = new THREE.PointLight(0xff7b29, 1.5, 45);
  fireLight.position.set(-10, 8, -10);
  scene.add(fireLight);

  const spotLight = new THREE.DirectionalLight(0xffffff, 0.9);
  spotLight.position.set(6, 18, 10);
  scene.add(spotLight);

  // 3. 戰場地形大地與環繞山脈
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.MeshStandardMaterial({ color: 0x3b332b, roughness: 0.85 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.52;
  scene.add(ground);

  const gridHelper = new THREE.GridHelper(60, 36, 0x92400e, 0x57534e);
  gridHelper.position.y = -0.5;
  scene.add(gridHelper);

  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const rad = 18 + (i % 3) * 2.5;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(4.2 + (i % 2) * 1.5, 4.5 + (i % 3) * 1.8, 5),
      new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.9 })
    );
    hill.position.set(Math.cos(a) * rad, 1.6, Math.sin(a) * rad);
    hill.rotation.y = a;
    scene.add(hill);
  }

  // 4. 軍用重裝沙盤底座
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(6.6, 0.45, 14.0),
    new THREE.MeshStandardMaterial({ color: 0x3f4e3a, roughness: 0.45, metalness: 0.3 })
  );
  base.position.y = -0.26;
  scene.add(base);

  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) {
    const camp = CAMPS.has(`${r}-${c}`), hq = HQS.has(`${r}-${c}`);
    const tile = new THREE.Mesh(
      camp ? new THREE.CylinderGeometry(0.45,0.45,0.08,24) : new THREE.BoxGeometry(0.95,0.08,0.85),
      new THREE.MeshStandardMaterial({ color: camp ? 0x16a34a : (hq ? 0xdc2626 : 0x64748b), metalness: 0.2 })
    );
    tile.position.set((c-2)*1.15, 0, (r-5.5)*1.08);
    tile.userData = {r, c};
    scene.add(tile);
  }

  // 5. 戰場飄浮火星餘燼粒子
  const emberCount = 80;
  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(emberCount * 3);
  for (let i = 0; i < emberCount; i++) {
    emberPos[i*3] = (Math.random() - 0.5) * 24;
    emberPos[i*3+1] = Math.random() * 11;
    emberPos[i*3+2] = (Math.random() - 0.5) * 24;
  }
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(
    emberGeo,
    new THREE.PointsMaterial({ color: 0xfb923c, size: 0.18, transparent: true, opacity: 0.9 })
  );
  scene.add(embers);

  raycaster = new THREE.Raycaster(); mouse = new THREE.Vector2();
  const dom = renderer.domElement;
  dom.style.touchAction = 'none';

  // 支援電腦滑鼠 ＋ 手機單指旋轉 ＋ 手機雙指捏合縮放
  let pinchDist = 0;
  dom.addEventListener('touchstart', e => {
    if (e.touches.length === 2) {
      drag = true;
      pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    } else if (e.touches.length === 1) {
      drag = false;
      prev = { x: e.touches[0].clientX };
    }
  }, { passive: false });

  dom.addEventListener('touchmove', e => {
    e.preventDefault();
    if (e.touches.length === 2) {
      const newDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      if (pinchDist > 0) {
        dist = Math.max(8, Math.min(24, dist - (newDist - pinchDist) * 0.045));
        updateCam();
      }
      pinchDist = newDist;
    } else if (e.touches.length === 1) {
      const dx = e.touches[0].clientX - prev.x;
      if (Math.abs(dx) > 5) drag = true;
      angle -= dx * 0.01;
      updateCam();
      prev = { x: e.touches[0].clientX };
    }
  }, { passive: false });

  dom.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') { drag = false; prev = { x: e.clientX }; } });
  dom.addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch' && e.buttons === 1) {
      const dx = e.clientX - prev.x;
      if (Math.abs(dx) > 4) drag = true;
      angle -= dx * 0.008;
      updateCam();
      prev = { x: e.clientX };
    }
  });
  dom.addEventListener('pointerup', e => { if (!drag) onBoardClick(e); });
  dom.addEventListener('wheel', e => {
    dist = Math.max(8, Math.min(24, dist + e.deltaY * 0.01));
    updateCam();
  });

  window.addEventListener('resize', () => {
    const nw = box.clientWidth, nh = box.clientHeight;
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  });

  resetGame3D();

  let tick = 0;
  (function loop(){
    requestAnimationFrame(loop);
    tick += 0.03;
    fireLight.intensity = 1.4 + Math.sin(tick * 2.5) * 0.25;
    const posArr = embers.geometry.attributes.position.array;
    for (let i = 0; i < emberCount; i++) {
      posArr[i*3+1] += 0.025;
      posArr[i*3] += Math.sin(tick + i) * 0.005;
      if (posArr[i*3+1] > 11) posArr[i*3+1] = 0;
    }
    embers.geometry.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  })();
}

window.addEventListener('load', () => start3D(0));
