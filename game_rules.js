const PIECE_DEFS = [
  { name: '司令', rank: 9, count: 1 }, { name: '軍長', rank: 8, count: 1 },
  { name: '師長', rank: 7, count: 2 }, { name: '旅長', rank: 6, count: 2 },
  { name: '團長', rank: 5, count: 2 }, { name: '營長', rank: 2, count: 2 },
  { name: '連長', rank: 3, count: 3 }, { name: '排長', rank: 2, count: 3 },
  { name: '工兵', rank: 1, count: 3 }, { name: '地雷', rank: 11, count: 3 },
  { name: '炸彈', rank: 10, count: 2 }, { name: '軍旗', rank: 0, count: 1 }
];

const ROWS = 12, COLS = 5;
const CAMPS = new Set(['2-1','2-3','3-2','4-1','4-3','7-1','7-3','8-2','9-1','9-3']);
const HQS = new Set(['0-1','0-3','11-1','11-3']);

let board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
let turn = 'red';
let selected = null;
let gameOver = false;

function initGameBoard() {
  board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  turn = 'red';
  selected = null;
  gameOver = false;

  const deck = [];
  ['red', 'blue'].forEach(side => {
    PIECE_DEFS.forEach(p => {
      for (let i = 0; i < p.count; i++) {
        deck.push({ side, name: p.name, rank: p.rank, revealed: false });
      }
    });
  });

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  let idx = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (CAMPS.has(`${r}-${c}`)) continue;
      if (idx < deck.length) board[r][c] = deck[idx++];
    }
  }
}

function getValidMoves(r, c) {
  const p = board[r][c];
  if (!p || !p.revealed || p.rank === 11 || p.rank === 0 || HQS.has(`${r}-${c}`)) return [];
  const moves = [];
  const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
  if (CAMPS.has(`${r}-${c}`)) dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);

  dirs.forEach(([dr, dc]) => {
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;
    if (CAMPS.has(`${nr}-${nc}`) && !CAMPS.has(`${r}-${c}`) && Math.abs(dr) + Math.abs(dc) > 1) return;
    const target = board[nr][nc];
    if (!target) {
      moves.push([nr, nc]);
    } else if (target.revealed && target.side !== p.side && !CAMPS.has(`${nr}-${nc}`)) {
      moves.push([nr, nc]);
    }
  });
  return moves;
}

function resolveCombat(att, def) {
  if (att.rank === 10 || def.rank === 10) return 'both'; // 炸彈同歸於盡
  if (def.rank === 11) return att.rank === 1 ? 'win' : 'both'; // 只有工兵能挖地雷
  if (def.rank === 0) return 'flag'; // 扛走軍旗獲勝
  if (att.rank > def.rank) return 'win';
  if (att.rank === def.rank) return 'both';
  return 'lose';
}

function getBoardSummaryText() {
  let redAlive = [], blueAlive = [], hiddenCount = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (!p.revealed) hiddenCount++;
      else if (p.side === 'red') redAlive.push(`${p.name}(${r},${c})`);
      else blueAlive.push(`${p.name}(${r},${c})`);
    }
  }
  return `未翻開暗棋：${hiddenCount}顆｜紅方(玩家)明棋：${redAlive.join('、') || '無'}｜藍方(AI)明棋：${blueAlive.join('、') || '無'}`;
}

function runAiTurn(onUpdateCallback) {
  if (gameOver || turn !== 'blue') return;
  const actions = [];

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (!p.revealed) {
        actions.push({ type: 'flip', r, c, score: 10 });
      } else if (p.side === 'blue') {
        getValidMoves(r, c).forEach(([nr, nc]) => {
          const target = board[nr][nc];
          let score = 5;
          if (target) {
            const res = resolveCombat(p, target);
            if (res === 'flag') score = 999;
            else if (res === 'win') score = 50 + target.rank * 5;
            else if (res === 'both' && target.rank >= 8) score = 40;
            else score = -20;
          }
          actions.push({ type: 'move', r, c, nr, nc, score });
        });
      }
    }
  }

  if (actions.length === 0) {
    gameOver = true;
    onUpdateCallback("🏆 藍方無棋可走，紅方指揮官獲得最終勝利！", 'victory');
    return;
  }

  actions.sort((a, b) => b.score - a.score);
  const topPool = actions.filter(a => a.score >= actions[0].score - 5);
  const act = topPool[Math.floor(Math.random() * topPool.length)];

  if (act.type === 'flip') {
    board[act.r][act.c].revealed = true;
    const p = board[act.r][act.c];
    turn = 'red';
    onUpdateCallback(`🔵 藍方翻開了【${p.side === 'red' ? '紅方' : '藍方'}${p.name}】，輪到紅方行動`, 'flip');
  } else {
    const att = board[act.r][act.c], def = board[act.nr][act.nc];
    if (!def) {
      board[act.nr][act.nc] = att; board[act.r][act.c] = null;
      turn = 'red';
      onUpdateCallback(`🔵 藍方移動了【${att.name}】，輪到紅方行動`, 'move');
    } else {
      const outcome = resolveCombat(att, def);
      if (outcome === 'flag') {
        board[act.nr][act.nc] = att; board[act.r][act.c] = null; gameOver = true;
        onUpdateCallback("💀 藍方奪取了紅方軍旗，藍方獲勝！點擊重新開局再戰！", 'explosion');
      } else if (outcome === 'win') {
        board[act.nr][act.nc] = att; board[act.r][act.c] = null; turn = 'red';
        onUpdateCallback(`🔵 藍方【${att.name}】消滅了紅方【${def.name}】，輪到紅方`, 'capture');
      } else if (outcome === 'both') {
        board[act.nr][act.nc] = null; board[act.r][act.c] = null; turn = 'red';
        onUpdateCallback(`💥 藍方【${att.name}】與紅方【${def.name}】同歸於盡！`, 'explosion');
      } else {
        board[act.r][act.c] = null; turn = 'red';
        onUpdateCallback(`🛡️ 藍方【${att.name}】撞上紅方【${def.name}】陣亡！`, 'capture');
      }
    }
  }
}
