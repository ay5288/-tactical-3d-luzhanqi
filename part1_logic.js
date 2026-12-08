const SoundFX = (() => {
  let ctx = null, muted = false;
  const init = () => { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); };
  const tone = (f1, f2, type, dur, vol) => {
    if (muted) return; init();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(f2, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur + 0.02);
  };
  return {
    flip: () => tone(320, 780, 'triangle', 0.1, 0.25),
    move: () => tone(190, 65, 'sine', 0.12, 0.35),
    hit: () => { tone(520, 140, 'sawtooth', 0.25, 0.2); tone(880, 180, 'sawtooth', 0.22, 0.15); },
    boom: () => {
      if (muted) return; init();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf; flt.type = 'lowpass'; flt.frequency.setValueAtTime(400, ctx.currentTime); flt.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.48);
      g.gain.setValueAtTime(0.5, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      src.connect(flt); flt.connect(g); g.connect(ctx.destination); src.start();
    },
    win: () => [523, 659, 784, 1046].forEach((n, i) => setTimeout(() => tone(n, n, 'triangle', 0.35, 0.25), i * 130)),
    toggle: () => (muted = !muted)
  };
})();

const DEFS = [
  {n:'司令',r:9,c:1},{n:'軍長',r:8,c:1},{n:'師長',r:7,c:2},{n:'旅長',r:6,c:2},{n:'團長',r:5,c:2},{n:'營長',r:4,c:2},
  {n:'連長',r:3,c:3},{n:'排長',r:2,c:3},{n:'工兵',r:1,c:3},{n:'地雷',r:11,c:3},{n:'炸彈',r:10,c:2},{n:'軍旗',r:0,c:1}
];
const ROWS = 12, COLS = 5;
const CAMPS = new Set(['2-1','2-3','3-2','4-1','4-3','7-1','7-3','8-2','9-1','9-3']);
const HQS = new Set(['0-1','0-3','11-1','11-3']);
let board = [], turn = 'red', sel = null, over = false;

function setStatus(t) { document.getElementById('statusBar').innerText = t; }
function toggleAudio() { document.getElementById('soundBtn').innerText = SoundFX.toggle() ? "🔇 音效：關" : "🔊 音效：開"; }

function initBoard() {
  board = Array.from({length: ROWS}, () => Array(COLS).fill(null));
  turn = 'red'; sel = null; over = false;
  const deck = [];
  ['red','blue'].forEach(s => DEFS.forEach(p => { for(let i=0;i<p.c;i++) deck.push({s, n:p.n, r:p.r, rev:false}); }));
  deck.sort(() => Math.random() - 0.5);
  let k = 0;
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) if(!CAMPS.has(`${r}-${c}`) && k < deck.length) board[r][c] = deck[k++];
}

function validMoves(r, c) {
  const p = board[r][c];
  if (!p || !p.rev || p.r === 11 || p.r === 0 || HQS.has(`${r}-${c}`)) return [];
  const res = [], dirs = [[-1,0],[1,0],[0,-1],[0,1]];
  if (CAMPS.has(`${r}-${c}`)) dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
  dirs.forEach(([dr, dc]) => {
    const nr = r+dr, nc = c+dc;
    if (nr<0||nr>=ROWS||nc<0||nc>=COLS) return;
    if (CAMPS.has(`${nr}-${nc}`) && !CAMPS.has(`${r}-${c}`) && Math.abs(dr)+Math.abs(dc)>1) return;
    const t = board[nr][nc];
    if (!t || (t.rev && t.s !== p.s && !CAMPS.has(`${nr}-${nc}`))) res.push([nr, nc]);
  });
  return res;
}

function fight(a, d) {
  if (a.r === 10 || d.r === 10) return 'both';
  if (d.r === 11) return a.r === 1 ? 'win' : 'both';
  if (d.r === 0) return 'flag';
  return a.r > d.r ? 'win' : (a.r === d.r ? 'both' : 'lose');
}

function aiStep() {
  if (over || turn !== 'blue') return;
  const acts = [];
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) {
    const p = board[r][c]; if (!p) continue;
    if (!p.rev) acts.push({t:'flip', r, c, sc:10});
    else if (p.s==='blue') validMoves(r,c).forEach(([nr,nc]) => {
      const tgt = board[nr][nc]; let sc = 5;
      if (tgt) { const f = fight(p,tgt); sc = f==='flag'?999:(f==='win'?50+tgt.r*5:(f==='both'&&tgt.r>=8?40:-20)); }
      acts.push({t:'move', r, c, nr, nc, sc});
    });
  }
  if (!acts.length) { over = true; SoundFX.win(); setStatus("🏆 藍方無棋可走，紅方指揮官獲得勝利！"); return; }
  acts.sort((a,b) => b.sc - a.sc);
  const a = acts[0];
  if (a.t === 'flip') {
    board[a.r][a.c].rev = true; SoundFX.flip(); turn = 'red';
    setStatus(`🔵 藍方翻開【${board[a.r][a.c].n}】，輪到紅方行動`);
  } else {
    const att = board[a.r][a.c], def = board[a.nr][a.nc];
    if (!def) { board[a.nr][a.nc]=att; board[a.r][a.c]=null; SoundFX.move(); turn='red'; setStatus(`🔵 藍方移動【${att.n}】，輪到紅方`); }
    else {
      const f = fight(att, def);
      if (f==='flag') { board[a.nr][a.nc]=att; board[a.r][a.c]=null; over=true; SoundFX.boom(); setStatus("💀 藍方奪走紅方軍旗，藍方獲勝！"); }
      else if (f==='win') { board[a.nr][a.nc]=att; board[a.r][a.c]=null; SoundFX.hit(); turn='red'; setStatus(`🔵 藍方【${att.n}】吃掉紅方【${def.n}】`); }
      else if (f==='both') { board[a.nr][a.nc]=null; board[a.r][a.c]=null; SoundFX.boom(); turn='red'; setStatus(`💥 雙方【${att.n}】與【${def.n}】同歸於盡！`); }
      else { board[a.r][a.c]=null; SoundFX.hit(); turn='red'; setStatus(`🛡️ 藍方【${att.n}】撞上紅方【${def.n}】陣亡！`); }
    }
  }
  sync3D();
}
