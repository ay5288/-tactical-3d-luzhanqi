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
    setStatus("⚠️ 3D 引擎載入逾時，請點下方重新整理按鈕"); return;
  }
  const box = document.getElementById('canvasBox');
  const w = box.clientWidth || window.innerWidth, h = box.clientHeight || (window.innerHeight - 160);
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b111e);
  camera = new THREE.PerspectiveCamera(45, w/h, 0.1, 100);
  const updateCam = () => { camera.position.set(Math.sin(angle)*dist, dist*0.95, Math.cos(angle)*dist); camera.lookAt(0,0,0); };
  updateCam();
  renderer = new THREE.WebGLRenderer({antialias:true}); renderer.setSize(w, h); box.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0xffffff, 0.85));
  const dl = new THREE.DirectionalLight(0xffeedd, 0.85); dl.position.set(8, 16, 10); scene.add(dl);
  const base = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.4, 13.8), new THREE.MeshStandardMaterial({color:0x1e293b}));
  base.position.y = -0.25; scene.add(base);
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) {
    const camp = CAMPS.has(`${r}-${c}`), hq = HQS.has(`${r}-${c}`);
    const tile = new THREE.Mesh(camp ? new THREE.CylinderGeometry(0.45,0.45,0.08,24) : new THREE.BoxGeometry(0.95,0.08,0.85), new THREE.MeshStandardMaterial({color: camp?0x16a34a:(hq?0xdc2626:0x475569)}));
    tile.position.set((c-2)*1.15, 0, (r-5.5)*1.08); tile.userData = {r, c}; scene.add(tile);
  }
  raycaster = new THREE.Raycaster(); mouse = new THREE.Vector2();
  const dom = renderer.domElement;
  dom.style.touchAction = 'none';
  dom.addEventListener('pointerdown', e => { drag = false; prev = {x: e.clientX}; });
  dom.addEventListener('pointermove', e => { if(e.buttons===1 || e.pointerType==='touch'){ if(Math.abs(e.clientX-prev.x)>5) drag=true; angle -= (e.clientX-prev.x)*0.009; updateCam(); prev={x:e.clientX}; }});
  dom.addEventListener('pointerup', e => { if(!drag) onBoardClick(e); });
  dom.addEventListener('wheel', e => { dist = Math.max(9, Math.min(22, dist + e.deltaY*0.01)); updateCam(); });
  window.addEventListener('resize', () => { const nw=box.clientWidth, nh=box.clientHeight; camera.aspect=nw/nh; camera.updateProjectionMatrix(); renderer.setSize(nw,nh); });
  resetGame3D();
  (function loop(){ requestAnimationFrame(loop); renderer.render(scene, camera); })();
}

window.addEventListener('load', () => start3D(0));
