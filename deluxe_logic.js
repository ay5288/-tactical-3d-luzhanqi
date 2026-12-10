let autoPlay = false, setupPhase = false, deadLog = [];

function finishSetup() {
  setupPhase = false;
  sel = null;
  sync3D();
}

function updateWarStats() {
  let rCnt = 0, bCnt = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c]) board[r][c].s === 'red' ? rCnt++ : bCnt++;
    }
  }
  const rEl = document.getElementById('redScoreTxt');
  const bEl = document.getElementById('blueScoreTxt');
  const dEl = document.getElementById('deadListTxt');
  if (rEl) rEl.innerText = `🔴 紅軍存活：${rCnt} 子`;
  if (bEl) bEl.innerText = `🔵 藍軍存活：${bCnt} 子`;
  if (dEl) dEl.innerText = deadLog.length ? `戰損：${deadLog.slice(-4).join('、')}` : '戰損：尚無陣亡';
}

function initBoard() {
  board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  turn = 'red'; sel = null; over = false; historyStack = [];
  deadLog = []; autoPlay = false;
  const autoBtn = document.getElementById('autoBtn');
  if (autoBtn) autoBtn.innerText = "🤖 AI託管：關";

  if (currentMode === 'flip') {
    setupPhase = false;
    const deck = [];
    ['red', 'blue'].forEach(s => DEFS.forEach(p => {
      for (let i = 0; i < p.c; i++) deck.push({ s, n: p.n, r: p.r, rev: false });
    }));
    deck.sort(() => Math.random() - 0.5);
    let k = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!CAMPS.has(`${r}-${c}`) && k < deck.length) board[r][c] = deck[k++];
      }
    }
  } else {
    setupPhase = true;
    const blueList = buildFormation('blue', currentMode);
    const redList = buildFormation('red', currentMode);
    let bi = 0, ri = 0;
    for (let r = 0; r < 6; r++) for (let c = 0; c < COLS; c++) if (!CAMPS.has(`${r}-${c}`)) board[r][c] = blueList[bi++];
    for (let r = 6; r < 12; r++) for (let c = 0; c < COLS; c++) if (!CAMPS.has(`${r}-${c}`)) board[r][c] = redList[ri++];
  }
  updateWarStats();
}

function validMoves(r, c) {
  const p = board[r][c];
  if (!p || !p.rev || p.r === 11 || p.r === 0 || HQS.has(`${r}-${c}`)) return [];
  const res = new Set();
  const addOk = (nr, nc) => {
    const t = board[nr][nc];
    if (!t || (t.rev && t.s !== p.s && !CAMPS.has(`${nr}-${nc}`))) res.add(`${nr},${nc}`);
  };
  const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
  if (CAMPS.has(`${r}-${c}`)) dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
  dirs.forEach(([dr, dc]) => {
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;
    if (CAMPS.has(`${nr}-${nc}`) && !CAMPS.has(`${r}-${c}`) && Math.abs(dr) + Math.abs(dc) > 1) return;
    addOk(nr, nc);
  });
  if (isRail(r, c)) {
    if (p.r === 1) {
      const q = [[r, c]], vis = new Set([`${r},${c}`]);
      while (q.length) {
        const [cr, cc] = q.shift();
        [[-1,0],[1,0],[0,-1],[0,1]].forEach(([dr, dc]) => {
          const nr = cr + dr, nc = cc + dc, key = `${nr},${nc}`;
          if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && isRail(nr, nc) && !vis.has(key)) {
            vis.add(key);
            if (!board[nr][nc]) { res.add(key); q.push([nr, nc]); } else addOk(nr, nc);
          }
        });
      }
    } else {
      [[-1,0],[1,0],[0,-1],[0,1]].forEach(([dr, dc]) => {
        let nr = r + dr, nc = c + dc;
        while (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && isRail(nr, nc)) {
          if (!board[nr][nc]) { res.add(`${nr},${nc}`); nr += dr; nc += dc; } else { addOk(nr, nc); break; }
        }
      });
    }
  }
  return Array.from(res).map(s => s.split(',').map(Number));
}

function fight(a, d) {
  if (a.r === 10 || d.r === 10) return 'both';
  if (d.r === 11) return a.r === 1 ? 'win' : 'both';
  if (d.r === 0) return 'flag';
  return a.r > d.r ? 'win' : (a.r === d.r ? 'both' : 'lose');
}

function saveSnapshot() {
  historyStack.push(JSON.parse(JSON.stringify(board)));
  if (historyStack.length > 6) historyStack.shift();
}

function useUndoProp() {
  if (!isVip) { openVipModal(); return; }
  if (!historyStack.length || over) { alert("目前沒有可悔棋的回合紀錄！"); return; }
  board = historyStack.pop(); turn = 'red'; sel = null; SoundFX.flip(); updateWarStats(); sync3D();
  setStatus("⏪ 已啟用 VIP 戰術悔棋，回到上一回合！");
}

function useRadarProp() {
  if (!isVip) { openVipModal(); return; }
  const hidden = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (board[r][c] && !board[r][c].rev) hidden.push([r, c]);
  if (!hidden.length) { alert("戰場上已無未翻開的暗棋囉！"); return; }
  const [rr, cc] = hidden[Math.floor(Math.random() * hidden.length)];
  const p = board[rr][cc]; SoundFX.flip();
  alert(`📡【VIP 天眼偵察報告】\n第 ${rr+1} 排第 ${cc+1} 列的暗棋為：【${p.s === 'red' ? '紅方' : '藍方'}${p.n}】！`);
}

function toggleAutoPlay() {
  if (setupPhase) finishSetup();
  autoPlay = !autoPlay;
  document.getElementById('autoBtn').innerText = autoPlay ? "🤖 AI託管：開" : "🤖 AI託管：關";
  if (autoPlay && turn === 'red' && !over) runRedAutoStep();
}

function runRedAutoStep() {
  if (!autoPlay || over || turn !== 'red') return;
  const acts = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = board[r][c]; if (!p) continue;
    if (!p.rev) acts.push({ t: 'flip', r, c, sc: 12 });
    else if (p.s === 'red') validMoves(r, c).forEach(([nr, nc]) => {
      const tgt = board[nr][nc]; let sc = (nr - 6) * -1.5;
      if (tgt) { const f = fight(p, tgt); sc = f === 'flag' ? 999 : (f === 'win' ? 55 + tgt.r * 6 : (f === 'both' ? (tgt.r >= 8 ? 45 : -25) : -50)); }
      acts.push({ t: 'move', r, c, nr, nc, sc });
    });
  }
  if (!acts.length) return;
  acts.sort((a, b) => b.sc - a.sc);
  const a = acts[0];
  if (a.t === 'flip') {
    board[a.r][a.c].rev = true; SoundFX.flip(); turn = 'blue';
    setStatus(`🤖 託管翻開【${board[a.r][a.c].n}】`); sync3D(); setTimeout(aiStep, 550);
  } else {
    const att = board[a.r][a.c], def = board[a.nr][a.nc];
    animatePieceSlide(a.r, a.c, a.nr, a.nc, () => {
      board[a.r][a.c] = null;
      if (!def) { board[a.nr][a.nc] = att; SoundFX.move(); }
      else {
        const f = fight(att, def);
        if (f === 'flag') { board[a.nr][a.nc] = att; over = true; addWinRecord(); SoundFX.win(); triggerExplosion3D(a.nr, a.nc); setStatus("🏆 AI 託管奪旗獲勝！"); updateWarStats(); sync3D(); return; }
        else if (f === 'win') { board[a.nr][a.nc] = att; deadLog.push(`藍${def.n}`); SoundFX.hit(); }
        else if (f === 'both') { board[a.nr][a.nc] = null; deadLog.push(`紅${att.n}`, `藍${def.n}`); SoundFX.boom(); triggerExplosion3D(a.nr, a.nc); }
        else { board[a.nr][a.nc] = def; deadLog.push(`紅${att.n}`); SoundFX.hit(); }
      }
      updateWarStats(); turn = 'blue'; sync3D(); setTimeout(aiStep, 550);
    });
  }
}

function aiStep() {
  if (over || turn !== 'blue') return;
  const acts = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = board[r][c]; if (!p) continue;
    if (!p.rev) acts.push({ t: 'flip', r, c, sc: 12 });
    else if (p.s === 'blue') validMoves(r, c).forEach(([nr, nc]) => {
      const tgt = board[nr][nc]; let sc = (5 - nr) * 1.5;
      if (tgt) { const f = fight(p, tgt); sc = f === 'flag' ? 999 : (f === 'win' ? 55 + tgt.r * 6 : (f === 'both' ? (tgt.r >= 8 ? 45 : -25) : -50)); }
      acts.push({ t: 'move', r, c, nr, nc, sc });
    });
  }
  if (!acts.length) { over = true; addWinRecord(); SoundFX.win(); setStatus("🏆 藍方無棋可走，紅方指揮官獲得最終勝利！"); return; }
  acts.sort((a, b) => b.sc - a.sc);
  const poolSize = aiLevel === 'easy' ? Math.min(5, acts.length) : (aiLevel === 'normal' ? Math.min(2, acts.length) : 1);
  const a = acts[Math.floor(Math.random() * poolSize)];
  if (a.t === 'flip') {
    board[a.r][a.c].rev = true; SoundFX.flip(); turn = 'red';
    setStatus(`🔵 藍方翻開【${board[a.r][a.c].n}】，輪到紅方行動`);
    sync3D();
    if (autoPlay) setTimeout(runRedAutoStep, 600);
  } else {
    const att = board[a.r][a.c], def = board[a.nr][a.nc];
    animatePieceSlide(a.r, a.c, a.nr, a.nc, () => {
      if (!def) { board[a.nr][a.nc] = att; board[a.r][a.c] = null; SoundFX.move(); turn = 'red'; setStatus(`🔵 藍方調動【${att.n}】，輪到紅方`); }
      else {
        const f = fight(att, def);
        if (f === 'flag') { board[a.nr][a.nc] = att; board[a.r][a.c] = null; over = true; SoundFX.boom(); triggerExplosion3D(a.nr, a.nc); setStatus("💀 藍方奪走紅方軍旗，藍方獲勝！"); }
        else if (f === 'win') { board[a.nr][a.nc] = att; board[a.r][a.c] = null; deadLog.push(`紅${def.n}`); SoundFX.hit(); turn = 'red'; setStatus(`🔵 藍方【${att.n}】擊敗紅方【${def.n}】`); }
        else if (f === 'both') { board[a.nr][a.nc] = null; board[a.r][a.c] = null; deadLog.push(`藍${att.n}`, `紅${def.n}`); SoundFX.boom(); triggerExplosion3D(a.nr, a.nc); turn = 'red'; setStatus(`💥 雙方【${att.n}】與【${def.n}】同歸於盡！`); }
        else { board[a.r][a.c] = null; deadLog.push(`藍${att.n}`); SoundFX.hit(); turn = 'red'; setStatus(`🛡️ 藍方【${att.n}】撞上紅方【${def.n}】陣亡！`); }
      }
      updateWarStats(); sync3D();
      if (autoPlay && !over) setTimeout(runRedAutoStep, 600);
    });
  }
}
