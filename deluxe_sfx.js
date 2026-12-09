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
    flip: () => tone(340, 820, 'triangle', 0.1, 0.25),
    move: () => tone(210, 70, 'sine', 0.12, 0.35),
    hit: () => { tone(540, 150, 'sawtooth', 0.25, 0.22); tone(920, 190, 'sawtooth', 0.22, 0.16); },
    boom: () => {
      if (muted) return; init();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.55, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf; flt.type = 'lowpass'; flt.frequency.setValueAtTime(450, ctx.currentTime); flt.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.52);
      g.gain.setValueAtTime(0.55, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.54);
      src.connect(flt); flt.connect(g); g.connect(ctx.destination); src.start();
    },
    win: () => [523, 659, 784, 1046].forEach((n, i) => setTimeout(() => tone(n, n, 'triangle', 0.38, 0.28), i * 130)),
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
const RAIL_ROWS = new Set([1, 5, 6, 10]);
const RAIL_COLS = new Set([0, 4]);

let board = [], turn = 'red', sel = null, over = false, historyStack = [];
let currentMode = 'classic_snake', aiLevel = 'normal', currentSkin = 'standard';
let isVip = localStorage.getItem('war_vip_active') === '1';
let wins = parseInt(localStorage.getItem('war_wins') || '0', 10);

function isRail(r, c) { return r !== 0 && r !== 11 && (RAIL_ROWS.has(r) || RAIL_COLS.has(c)); }
function setStatus(t) { document.getElementById('statusBar').innerText = t; }
function toggleAudio() { document.getElementById('soundBtn').innerText = SoundFX.toggle() ? "🔇 靜音" : "🔊 音效"; }
function openLobby() { document.getElementById('lobbyModal').style.display = 'flex'; }
function openVipModal() { document.getElementById('vipModal').style.display = 'flex'; }

function updateRankUI() {
  const ranks = ['列兵', '少尉', '上校', '少將', '五星上將'];
  document.getElementById('rankBadge').innerText = `🏅 ${ranks[Math.min(4, Math.floor(wins / 2))]} (${wins}勝)`;
  if (isVip) document.getElementById('vipBtn').innerText = '👑 VIP已啟用';
}

function addWinRecord() { wins++; localStorage.setItem('war_wins', wins); updateRankUI(); }

async function activateVip() {
  const code = document.getElementById('vipCodeInput').value.trim();
  if (!code) { alert("請輸入 VIP 序號（測試碼：WAR2026VIP）"); return; }
  const res = await fetch('/api/verify_vip', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({code}) });
  const data = await res.json();
  alert(data.msg);
  if (data.valid) { isVip = true; localStorage.setItem('war_vip_active', '1'); updateRankUI(); document.getElementById('vipModal').style.display = 'none'; }
}

function buildFormation(side, style) {
  const snake = ['軍長','司令','炸彈','師長','旅長','團長','營長','連長','排長','工兵','師長','旅長','團長','營長','連長','炸彈','工兵','地雷','地雷','地雷','排長','排長','連長','工兵','軍旗'];
  const guard = ['師長','軍長','司令','師長','旅長','炸彈','團長','營長','團長','旅長','連長','工兵','炸彈','工兵','連長','排長','地雷','地雷','排長','工兵','營長','軍旗','地雷','排長','連長'];
  const mapObj = {}; DEFS.forEach(d => mapObj[d.n] = d.r);
  const pieces = (style === 'classic_guard' ? guard : snake).map(n => ({ s: side, n, r: mapObj[n], rev: true }));
  return side === 'blue' ? pieces.reverse() : pieces;
}
