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

function makeTex(txt, rank, bg, bd, txtCol = '#ffffff') {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d');
  // 圓形戰術徽章底盤
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 256);
  // 外圈雙層金屬光環與戰術準星刻度
  ctx.strokeStyle = bd; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(128, 128, 108, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(128, 128, 92, 0, Math.PI * 2); ctx.stroke();
  // 四方位戰術準星線
  [[128,12,128,32],[128,224,128,244],[12,128,32,128],[224,128,244,128]].forEach(([x1,y1,x2,y2]) => {
    ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
  });
  // 中央立體漢字
  ctx.fillStyle = txtCol; ctx.font = 'bold 82px "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(txt, 128, rank >= 1 && rank <= 9 ? 118 : 130);
  // 底部星級標示
  if (rank >= 1 && rank <= 9) {
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = bd;
    const stars = rank >= 8 ? '★★★' : (rank >= 5 ? '★★' : (rank === 1 ? '🛠️工兵' : '★'));
    ctx.fillText(stars, 128, 184);
  }
  return new THREE.CanvasTexture(cv);
}

function sync3D() {
  meshes.forEach(m => scene.remove(m)); meshes = [];
  rings.forEach(m => scene.remove(m)); rings = [];

  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) {
    const p = board[r][c]; if (!p) continue;
    const group = new THREE.Group();
    let tex, bodyCol, rimCol;

    if (!p.rev) {
      tex = makeTex('軍', -1, '#1e293b', '#94a3b8', '#e2e8f0');
      bodyCol = 0x1e293b; rimCol = 0x64748b;
    } else if (currentSkin === 'vip_gold') {
      tex = p.s === 'red' ? makeTex(p.n, p.r, '#18181b', '#fbbf24', '#fde047') : makeTex(p.n, p.r, '#090d16', '#38bdf8', '#7dd3fc');
      bodyCol = p.s === 'red' ? 0x27272a : 0x0f172a;
      rimCol = p.s === 'red' ? 0xf59e0b : 0x0284c7;
    } else {
      tex = p.s === 'red' ? makeTex(p.n, p.r, '#991b1b', '#fcd34d', '#ffffff') : makeTex(p.n, p.r, '#1e40af', '#7dd3fc', '#ffffff');
      bodyCol = p.s === 'red' ? 0x7f1d1d : 0x1e3a8a;
      rimCol = p.s === 'red' ? 0xfbbf24 : 0x38bdf8;
    }

    // 1. 八角立體軍徽主體（CylinderGeometry 8邊形打造個性切面）
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyCol, metalness: 0.55, roughness: 0.3 });
    const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
    const bodyMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.49, 0.26, 8),
      [bodyMat, topMat, bodyMat]
    );
    bodyMesh.rotation.y = Math.PI / 8;
    group.add(bodyMesh);

    // 2. 金屬護甲外環
    const rimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.035, 8, 8),
      new THREE.MeshStandardMaterial({ color: rimCol, metalness: 0.85, roughness: 0.2 })
    );
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.rotation.z = Math.PI / 8;
    rimMesh.position.y = -0.06;
    group.add(rimMesh);

    // 3. 明棋專屬立體 3D 兵種浮雕（司令皇冠、炸彈/地雷引信核心、軍旗三角旗）
    if (p.rev) {
      if (p.r >= 8) {
        // 司令 / 軍長：側邊立體金色皇冠徽章
        const crown = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.11, 0),
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.1 })
        );
        crown.position.set(0, 0.18, -0.34);
        group.add(crown);
      } else if (p.r === 10 || p.r === 11) {
        // 炸彈 / 地雷：發光紅橘引信核心
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 10, 10),
          new THREE.MeshBasicMaterial({ color: p.r === 10 ? 0xf97316 : 0xef4444 })
        );
        core.position.set(0, 0.16, -0.34);
        group.add(core);
      } else if (p.r === 0) {
        // 軍旗：立體指揮戰旗
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 8), new THREE.MeshStandardMaterial({ color: 0xfef08a }));
        pole.position.set(-0.26, 0.25, -0.26);
        const flag = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 3), new THREE.MeshStandardMaterial({ color: p.s === 'red' ? 0xef4444 : 0x3b82f6 }));
        flag.rotation.z = -Math.PI / 2;
        flag.position.set(-0.12, 0.38, -0.26);
        group.add(pole, flag);
      }
    }

    const isSel = sel && sel[0]===r && sel[1]===c;
    group.position.set((c-2)*1.15, isSel ? 0.52 : 0.18, (r-5.5)*1.08);
    // 讓所有子物件點擊時都能回傳 (r, c)
    group.userData = { r, c };
    group.traverse(child => { child.userData = { r, c }; });
    scene.add(group);
    meshes.push(group);
  }

  if (sel) validMoves(sel[0], sel[1]).forEach(([mr, mc]) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.45, 8),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set((mc-2)*1.15, 0.06, (mr-5.5)*1.08);
    ring.userData = { r: mr, c: mc };
    scene.add(ring); rings.push(ring);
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
