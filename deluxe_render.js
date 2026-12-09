let scene, camera, renderer, raycaster, mouse, meshes = [], rings = [], particles = [];
let drag = false, prev = {x:0}, angle = 0, dist = 15.8, shakeTime = 0, isAnimating = false;

function launchBattle() {
  const skinChoice = document.getElementById('skinSelect').value;
  if (skinChoice === 'vip_gold' && !isVip) {
    alert("👑「豪華黑金帝王塗裝」需啟用 VIP 通行證！請點擊上方 VIP 通行證輸入序號（測試碼：WAR2026VIP）。");
    openVipModal();
    return;
  }
  currentMode = document.getElementById('gameMode').value;
  aiLevel = document.getElementById('aiDifficulty').value;
  currentSkin = skinChoice;
  document.getElementById('lobbyModal').style.display = 'none';
  initBoard();
  sync3D();
  setStatus(currentMode === 'flip' ? "🎲 暗棋快戰開始！點擊任一暗棋偵察" : "🏰 經典鐵路戰役開戰！點選紅方棋子進軍");
}

function makeTex(txt, bg, bd, txtCol = '#ffffff') {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0,0,256,192);
  ctx.strokeStyle = bd; ctx.lineWidth = 14; ctx.strokeRect(10,10,236,172);
  ctx.fillStyle = txtCol; ctx.font = 'bold 76px "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 128, 98);
  return new THREE.CanvasTexture(cv);
}

function sync3D() {
  meshes.forEach(m => scene.remove(m)); meshes = [];
  rings.forEach(m => scene.remove(m)); rings = [];
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) {
    const p = board[r][c]; if (!p) continue;
    let tex, sideCol;
    if (!p.rev) {
      tex = makeTex('軍', '#334155', '#94a3b8'); sideCol = 0x1e293b;
    } else if (currentSkin === 'vip_gold') {
      tex = p.s === 'red' ? makeTex(p.n, '#18181b', '#fbbf24', '#fcd34d') : makeTex(p.n, '#0f172a', '#38bdf8', '#7dd3fc');
      sideCol = p.s === 'red' ? 0xb45309 : 0x0369a1;
    } else {
      tex = p.s === 'red' ? makeTex(p.n, '#b91c1c', '#fcd34d') : makeTex(p.n, '#1d4ed8', '#7dd3fc');
      sideCol = p.s === 'red' ? 0x7f1d1d : 0x1e3a8a;
    }
    const side = new THREE.MeshStandardMaterial({ color: sideCol, metalness: currentSkin === 'vip_gold' ? 0.65 : 0.25, roughness: 0.35 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.72), [side,side,new THREE.MeshStandardMaterial({map:tex}),side,side,side]);
    const isSel = sel && sel[0]===r && sel[1]===c;
    mesh.position.set((c-2)*1.15, isSel ? 0.48 : 0.18, (r-5.5)*1.08);
    mesh.userData = {r, c};
    scene.add(mesh); meshes.push(mesh);
  }
  if (sel) validMoves(sel[0], sel[1]).forEach(([mr, mc]) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.43, 24), new THREE.MeshBasicMaterial({color: 0xfbbf24, side: THREE.DoubleSide}));
    ring.rotation.x = -Math.PI/2; ring.position.set((mc-2)*1.15, 0.06, (mr-5.5)*1.08);
    ring.userData = {r: mr, c: mc}; scene.add(ring); rings.push(ring);
  });
}

function animatePieceSlide(sr, sc, tr, tc, done) {
  const m = meshes.find(x => x.userData.r === sr && x.userData.c === sc);
  if (!m) { done(); return; }
  isAnimating = true;
  const sx = (sc-2)*1.15, sz = (sr-5.5)*1.08, tx = (tc-2)*1.15, tz = (tr-5.5)*1.08;
  let step = 0;
  function slide() {
    step++;
    const t = step / 10;
    m.position.set(sx + (tx - sx) * t, 0.25 + Math.sin(t * Math.PI) * 0.35, sz + (tz - sz) * t);
    if (step < 10) requestAnimationFrame(slide);
    else { isAnimating = false; done(); }
  }
  slide();
}

function triggerExplosion3D(r, c) {
  shakeTime = 16;
  const wx = (c-2)*1.15, wz = (r-5.5)*1.08;
  for (let i = 0; i < 28; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf97316 : 0xfacc15 }));
    p.position.set(wx, 0.3, wz);
    p.userData = { vx: (Math.random()-0.5)*0.22, vy: Math.random()*0.25 + 0.08, vz: (Math.random()-0.5)*0.22, life: 28 };
    scene.add(p); particles.push(p);
  }
}

function onBoardClick(e) {
  if (over || turn !== 'red' || isAnimating) return;
  const rect = renderer.domElement.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left)/rect.width)*2 - 1;
  mouse.y = -((e.clientY - rect.top)/rect.height)*2 + 1;
  raycaster.setFromCamera(mouse, camera);
  const hit = raycaster.intersectObjects(scene.children).find(h => h.object.userData && typeof h.object.userData.r === 'number');
  if (!hit) return;
  const {r, c} = hit.object.userData, cp = board[r][c];

  if (sel && validMoves(sel[0], sel[1]).some(([vr,vc]) => vr===r && vc===c)) {
    saveSnapshot();
    const sr = sel[0], sc = sel[1], att = board[sr][sc], def = board[r][c];
    sel = null;
    animatePieceSlide(sr, sc, r, c, () => {
      board[sr][sc] = null;
      if (!def) { board[r][c] = att; SoundFX.move(); setStatus(`🔴 紅方調動【${att.n}】，藍方思考中...`); }
      else {
        const f = fight(att, def);
        if (f==='flag') { board[r][c]=att; over=true; addWinRecord(); SoundFX.win(); triggerExplosion3D(r, c); setStatus("🏆 恭喜指揮官奪取藍方軍旗，獲得最終勝利！"); sync3D(); return; }
        else if (f==='win') { board[r][c]=att; SoundFX.hit(); setStatus(`⚔️ 紅方【${att.n}】擊敗藍方【${def.n}】！`); }
        else if (f==='both') { board[r][c]=null; SoundFX.boom(); triggerExplosion3D(r, c); setStatus(`💥 紅方【${att.n}】與藍方【${def.n}】同歸於盡！`); }
        else { board[r][c]=def; SoundFX.hit(); setStatus(`⚠️ 紅方【${att.n}】不敵藍方【${def.n}】陣亡！`); }
      }
      turn = 'blue'; sync3D(); setTimeout(aiStep, 550);
    });
    return;
  }

  if (cp && !cp.rev) {
    saveSnapshot();
    cp.rev = true; sel = null; SoundFX.flip();
    setStatus(`🔴 翻開【${cp.s==='red'?'紅方':'藍方'}${cp.n}】，藍方思考中...`);
    turn = 'blue'; sync3D(); setTimeout(aiStep, 550);
  } else if (cp && cp.rev && cp.s === 'red') {
    sel = [r, c]; SoundFX.move(); setStatus(`🔴 選中【${cp.n}】，點擊金色光環進行鐵路奔襲或移動`); sync3D();
  }
}
