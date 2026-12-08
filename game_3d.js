let scene, camera, renderer, raycaster, mouse;
let pieceMeshes = [], highlightMeshes = [];
let isDragging = false, prevMouse = { x: 0, y: 0 }, camAngle = 0, camDist = 15;

function init3DScene() {
  const container = document.getElementById('canvasBox');
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b111e);

  camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 100);
  updateCameraPos();

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  container.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.72));
  const dirLight = new THREE.DirectionalLight(0xffeedd, 0.85);
  dirLight.position.set(8, 16, 10);
  dirLight.castShadow = true;
  scene.add(dirLight);

  // 戰術沙盤底座
  const boardGeo = new THREE.BoxGeometry(6.4, 0.4, 13.8);
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.6, metalness: 0.2 });
  const boardMesh = new THREE.Mesh(boardGeo, boardMat);
  boardMesh.position.y = -0.25;
  scene.add(boardMesh);

  // 繪製 12x5 兵站格子、行營與大本營
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const pos = gridToWorld(r, c);
      const isCamp = CAMPS.has(`${r}-${c}`);
      const isHq = HQS.has(`${r}-${c}`);
      const geo = isCamp ? new THREE.CylinderGeometry(0.45, 0.45, 0.08, 24) : new THREE.BoxGeometry(0.95, 0.08, 0.85);
      const col = isCamp ? 0x2e7d32 : (isHq ? 0xb71c1c : 0x455a64);
      const tile = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col }));
      tile.position.set(pos.x, 0, pos.z);
      tile.userData = { r, c };
      scene.add(tile);
    }
  }

  raycaster = new THREE.Raycaster();
  mouse = new THREE.Vector2();

  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', e => { isDragging = false; prevMouse = { x: e.clientX, y: e.clientY }; });
  dom.addEventListener('pointermove', e => {
    if (e.buttons === 1) {
      const dx = e.clientX - prevMouse.x;
      if (Math.abs(dx) > 4) isDragging = true;
      camAngle -= dx * 0.008;
      updateCameraPos();
      prevMouse = { x: e.clientX, y: e.clientY };
    }
  });
  dom.addEventListener('pointerup', e => { if (!isDragging) handleBoardClick(e); });
  dom.addEventListener('wheel', e => {
    camDist = Math.max(9, Math.min(22, camDist + e.deltaY * 0.01));
    updateCameraPos();
  });

  window.addEventListener('resize', () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  });

  resetGame3D();
  animate3D();
}

function updateCameraPos() {
  camera.position.set(Math.sin(camAngle) * camDist, camDist * 0.92, Math.cos(camAngle) * camDist);
  camera.lookAt(0, 0, 0);
}

function gridToWorld(r, c) {
  return { x: (c - 2) * 1.15, z: (r - 5.5) * 1.08 };
}

function createPieceTexture(text, bgColor, borderColor) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 192;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = bgColor; ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = borderColor; ctx.lineWidth = 14; ctx.strokeRect(10, 10, 236, 172);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 74px "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 98);
  return new THREE.CanvasTexture(cv);
}

function sync3DPieces() {
  pieceMeshes.forEach(m => scene.remove(m));
  pieceMeshes = [];
  highlightMeshes.forEach(m => scene.remove(m));
  highlightMeshes = [];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      const pos = gridToWorld(r, c);
      const geo = new THREE.BoxGeometry(0.92, 0.28, 0.72);
      let topTex;
      if (!p.revealed) topTex = createPieceTexture('軍', '#37474f', '#90a4ae');
      else if (p.side === 'red') topTex = createPieceTexture(p.name, '#b71c1c', '#ffd54f');
      else topTex = createPieceTexture(p.name, '#0d47a1', '#81d4fa');

      const sideMat = new THREE.MeshStandardMaterial({ color: p.revealed ? (p.side === 'red' ? 0x7f0000 : 0x002171) : 0x263238 });
      const topMat = new THREE.MeshStandardMaterial({ map: topTex });
      const mesh = new THREE.Mesh(geo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
      const isSel = selected && selected[0] === r && selected[1] === c;
      mesh.position.set(pos.x, isSel ? 0.42 : 0.18, pos.z);
      mesh.userData = { r, c };
      scene.add(mesh);
      pieceMeshes.push(mesh);
    }
  }

  if (selected) {
    getValidMoves(selected[0], selected[1]).forEach(([mr, mc]) => {
      const pos = gridToWorld(mr, mc);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.42, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd54f, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(pos.x, 0.06, pos.z);
      ring.userData = { r: mr, c: mc };
      scene.add(ring);
      highlightMeshes.push(ring);
    });
  }
}

function handleBoardClick(e) {
  if (gameOver || turn !== 'red') return;
  const rect = renderer.domElement.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(mouse, camera);

  const hits = raycaster.intersectObjects(scene.children);
  const hit = hits.find(h => h.object.userData && typeof h.object.userData.r === 'number');
  if (!hit) return;

  const { r, c } = hit.object.userData;
  const clickedPiece = board[r][c];

  if (selected) {
    const valid = getValidMoves(selected[0], selected[1]).some(([vr, vc]) => vr === r && vc === c);
    if (valid) {
      executeRedMove(selected[0], selected[1], r, c);
      return;
    }
  }

  if (clickedPiece && !clickedPiece.revealed) {
    clickedPiece.revealed = true;
    selected = null;
    SoundFX.playFlip();
    setStatus(`🔴 翻開了【${clickedPiece.side === 'red' ? '紅方' : '藍方'}${clickedPiece.name}】，藍方思考中...`);
    turn = 'blue';
    sync3DPieces();
    setTimeout(triggerAiStep, 650);
  } else if (clickedPiece && clickedPiece.revealed && clickedPiece.side === 'red') {
    selected = [r, c];
    SoundFX.playMove();
    setStatus(`🔴 已選中【${clickedPiece.name}】，請點擊金色光環移動或攻擊`);
    sync3DPieces();
  }
}

function executeRedMove(sr, sc, tr, tc) {
  const att = board[sr][sc], def = board[tr][tc];
  selected = null;
  if (!def) {
    board[tr][tc] = att; board[sr][sc] = null;
    SoundFX.playMove();
    setStatus(`🔴 紅方移動【${att.name}】，藍方思考中...`);
  } else {
    const outcome = resolveCombat(att, def);
    if (outcome === 'flag') {
      board[tr][tc] = att; board[sr][sc] = null; gameOver = true;
      SoundFX.playVictory();
      setStatus("🏆 恭喜指揮官！成功奪取藍方軍旗獲得勝利！");
      sync3DPieces(); return;
    } else if (outcome === 'win') {
      board[tr][tc] = att; board[sr][sc] = null;
      SoundFX.playCapture();
      setStatus(`⚔️ 紅方【${att.name}】擊敗了藍方【${def.name}】！`);
    } else if (outcome === 'both') {
      board[tr][tc] = null; board[sr][sc] = null;
      SoundFX.playExplosion();
      setStatus(`💥 轟隆！紅方【${att.name}】與藍方【${def.name}】同歸於盡！`);
    } else {
      board[sr][sc] = null;
      SoundFX.playCapture();
      setStatus(`⚠️ 紅方【${att.name}】不敵藍方【${def.name}】陣亡！`);
    }
  }
  turn = 'blue';
  sync3DPieces();
  setTimeout(triggerAiStep, 650);
}

function triggerAiStep() {
  runAiTurn((msg, fxType) => {
    setStatus(msg);
    if (fxType === 'flip') SoundFX.playFlip();
    else if (fxType === 'move') SoundFX.playMove();
    else if (fxType === 'capture') SoundFX.playCapture();
    else if (fxType === 'explosion') SoundFX.playExplosion();
    else if (fxType === 'victory') SoundFX.playVictory();
    sync3DPieces();
  });
}

function resetGame3D() {
  initGameBoard();
  sync3DPieces();
  setStatus("🔴 戰局已重置！請點擊任意未翻開的暗棋開始戰鬥");
}

function animate3D() {
  requestAnimationFrame(animate3D);
  renderer.render(scene, camera);
}

window.addEventListener('DOMContentLoaded', init3DScene);
