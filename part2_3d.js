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

  // 1. 烽火戰場煙霧與暮光色調
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14110f);
  scene.fog = new THREE.FogExp2(0x1c1512, 0.026);

  camera = new THREE.PerspectiveCamera(45, w/h, 0.1, 120);
  const updateCam = () => { camera.position.set(Math.sin(angle)*dist, dist*0.92, Math.cos(angle)*dist); camera.lookAt(0,0,0); };
  updateCam();

  renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.setSize(w, h);
  box.appendChild(renderer.domElement);

  // 2. 戰場三點式光影（冷色月光 + 暖橘烽火光 + 沙盤頂部戰術聚光燈）
  scene.add(new THREE.AmbientLight(0x8d99ae, 0.65));
  const fireLight = new THREE.PointLight(0xff6b2b, 1.4, 35);
  fireLight.position.set(-10, 6, -8);
  scene.add(fireLight);

  const spotLight = new THREE.DirectionalLight(0xfff1d6, 0.95);
  spotLight.position.set(6, 18, 10);
  scene.add(spotLight);

  // 3. 戰場金屬網格大地與遠方起伏山脈戰壕輪廓
  const gridHelper = new THREE.GridHelper(60, 40, 0x5c4d3c, 0x2b2520);
  gridHelper.position.y = -0.5;
  scene.add(gridHelper);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.MeshStandardMaterial({ color: 0x1a1715, roughness: 0.9 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.52;
  scene.add(ground);

  // 環繞戰場的立體山稜掩體剪影
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rad = 22 + (i % 3) * 3;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(4.5 + (i % 2) * 2, 5 + (i % 4) * 1.8, 5),
      new THREE.MeshStandardMaterial({ color: 0x241f1c, roughness: 1 })
    );
    hill.position.set(Math.cos(a) * rad, 1.8, Math.sin(a) * rad);
    hill.rotation.y = a;
    scene.add(hill);
  }

  // 4. 軍用重裝沙盤底座（橄欖軍綠鋼板 + 黃銅邊框）
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(6.6, 0.45, 14.0),
    new THREE.MeshStandardMaterial({ color: 0x2b3328, roughness: 0.5, metalness: 0.35 })
  );
  base.position.y = -0.26;
  scene.add(base);

  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) {
    const camp = CAMPS.has(`${r}-${c}`), hq = HQS.has(`${r}-${c}`);
    const tile = new THREE.Mesh(
      camp ? new THREE.CylinderGeometry(0.45,0.45,0.08,24) : new THREE.BoxGeometry(0.95,0.08,0.85),
      new THREE.MeshStandardMaterial({ color: camp ? 0x15803d : (hq ? 0xb91c1c : 0x52525b), metalness: 0.25 })
    );
    tile.position.set((c-2)*1.15, 0, (r-5.5)*1.08);
    tile.userData = {r, c};
    scene.add(tile);
  }

  // 5. 戰場飄浮火星餘燼粒子（動態上升）
  const emberCount = 90;
  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(emberCount * 3);
  for (let i = 0; i < emberCount; i++) {
    emberPos[i*3] = (Math.random() - 0.5) * 26;
    emberPos[i*3+1] = Math.random() * 12;
    emberPos[i*3+2] = (Math.random() - 0.5) * 26;
  }
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(
    emberGeo,
    new THREE.PointsMaterial({ color: 0xff7b29, size: 0.16, transparent: true, opacity: 0.85 })
  );
  scene.add(embers);

  raycaster = new THREE.Raycaster(); mouse = new THREE.Vector2();
  const dom = renderer.domElement;
  dom.style.touchAction = 'none';
  dom.addEventListener('pointerdown', e => { drag = false; prev = {x: e.clientX}; });
  dom.addEventListener('pointermove', e => { if(e.buttons===1 || e.pointerType==='touch'){ if(Math.abs(e.clientX-prev.x)>5) drag=true; angle -= (e.clientX-prev.x)*0.009; updateCam(); prev={x:e.clientX}; }});
  dom.addEventListener('pointerup', e => { if(!drag) onBoardClick(e); });
  dom.addEventListener('wheel', e => { dist = Math.max(9, Math.min(22, dist + e.deltaY*0.01)); updateCam(); });
  window.addEventListener('resize', () => { const nw=box.clientWidth, nh=box.clientHeight; camera.aspect=nw/nh; camera.updateProjectionMatrix(); renderer.setSize(nw,nh); });

  resetGame3D();

  let tick = 0;
  (function loop(){
    requestAnimationFrame(loop);
    tick += 0.03;
    // 烽火光影微幅閃爍與火星緩緩飄升
    fireLight.intensity = 1.3 + Math.sin(tick * 2.5) * 0.25;
    const posArr = embers.geometry.attributes.position.array;
    for (let i = 0; i < emberCount; i++) {
      posArr[i*3+1] += 0.025;
      posArr[i*3] += Math.sin(tick + i) * 0.005;
      if (posArr[i*3+1] > 12) posArr[i*3+1] = 0;
    }
    embers.geometry.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  })();
}

window.addEventListener('load', () => start3D(0));
