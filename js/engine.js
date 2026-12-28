/* Engine cờ tướng/cờ úp mạnh hơn cho web: alpha-beta + TT + quiescence + PST */
(function (global) {
  'use strict';
  const X = global.Xiangqi || (typeof require !== 'undefined' ? require('./xiangqi.js') : null);
  const INF = 1000000;
  const MATE = 900000;

  const VAL = { K:10000, R:1200, N:500, C:550, B:180, A:180, P:120, '':0 };
  // Piece-square tables (from red perspective, row 0 = black side top)
  // Simplified but effective PSTs
  const PST_R = [
    0,0,6,14,14,14,6,0,0,
    0,0,10,20,30,20,10,0,0,
    2,0,8,20,20,20,8,0,2,
    2,10,12,24,24,24,12,10,2,
    4,10,16,26,26,26,16,10,4,
    4,10,18,28,28,28,18,10,4,
    2,10,14,24,24,24,14,10,2,
    2,6,10,20,20,20,10,6,2,
    0,4,8,18,18,18,8,4,0,
    0,0,6,14,14,14,6,0,0
  ];
  const PST_N = [
    0,10,20,20,20,20,20,10,0,
    10,30,40,40,40,40,40,30,10,
    20,40,50,60,60,60,50,40,20,
    20,40,60,80,80,80,60,40,20,
    20,40,60,90,90,90,60,40,20,
    20,50,70,90,90,90,70,50,20,
    10,40,60,70,70,70,60,40,10,
    10,30,40,50,50,50,40,30,10,
    10,20,30,40,40,40,30,20,10,
    0,10,20,30,30,30,20,10,0
  ];
  const PST_C = [
    6,6,0,10,14,10,0,6,6,
    6,6,0,24,24,24,0,6,6,
    6,6,0,10,24,10,0,6,6,
    6,10,12,14,14,14,12,10,6,
    6,10,14,16,16,16,14,10,6,
    6,10,14,16,18,16,14,10,6,
    6,10,12,14,14,14,12,10,6,
    4,6,10,14,14,14,10,6,4,
    4,4,6,10,16,10,6,4,4,
    4,4,0,10,10,10,0,4,4
  ];
  const PST_P = [
    0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,0,10,0,0,0,0,
    18,0,22,0,40,0,22,0,18,
    40,54,60,70,90,70,60,54,40,
    60,80,90,100,120,100,90,80,60,
    70,90,100,110,130,110,100,90,70,
    70,90,100,110,130,110,100,90,70
  ];
  const PST_K = [
    0,0,0,20,20,20,0,0,0,
    0,0,0,20,40,20,0,0,0,
    0,0,0,10,30,10,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,10,30,10,0,0,0,
    0,0,0,20,40,20,0,0,0,
    0,0,0,20,20,20,0,0,0
  ];
  const PST_A = [
    0,0,0,10,0,10,0,0,0,
    0,0,0,0,20,0,0,0,0,
    0,0,0,10,0,10,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,0,0,0,0,0,0,
    0,0,0,10,0,10,0,0,0,
    0,0,0,0,20,0,0,0,0,
    0,0,0,10,0,10,0,0,0
  ];
  const PST_B = PST_A; // elephants similar

  function pst(t, i, side) {
    // i is index 0..89 in board coordinates (row 0 top = black side)
    const table = t==='R'?PST_R : t==='N'?PST_N : t==='C'?PST_C : t==='P'?PST_P : t==='K'?PST_K : t==='A'?PST_A : PST_B;
    // For red, bottom is row 9; we want PST oriented so red advances "up" (toward row 0)
    // Our PSTs are written with row 0 at top (black home). For a red piece at row r, value is table[r*9+c] as "black perspective advancement"? 
    // Easier: use mirror for red.
    const r = Math.floor(i/9), c = i%9;
    const ri = side==='r' ? (9-r) : r; // flip for red so "forward" is high
    const ci = c;
    // Use red-oriented tables: higher rows in table = more advanced for red
    const idx2 = (9-ri)*9 + ci; // mirror vertically for red's advancement
    return table[idx2] || 0;
  }

  function pieceValue(p) { return VAL[X.upper(p)] || 0; }

  function evaluate(state) {
    // terminal
    const legal = X.legalMoves(state);
    if (legal.length === 0) {
      if (X.inCheck(state, state.turn)) return -MATE + statePly(state); // being mated
      return -MATE/2; // stalemate is bad
    }
    let score = 0;
    const b = state.board;
    let redMat = 0, blackMat = 0;
    for (let i=0;i<90;i++) {
      const p=b[i]; if(!p) continue;
      const s=X.sideOf(p), t=X.upper(p);
      const v = (VAL[t]||0) + pst(t,i,s);
      if (s==='r') { score += v; redMat += VAL[t]||0; }
      else { score -= v; blackMat += VAL[t]||0; }
    }
    // mobility
    const mob = legal.length;
    score += (state.turn==='r' ? mob : -mob) * 6;
    // check bonus
    // (small) - encourage giving check
    // king safety / rook open file
    score += rookBonus(b,'r') - rookBonus(b,'b');
    score += cannonBonus(b,'r') - cannonBonus(b,'b');
    // endgame: push king toward edge with less material
    if (redMat + blackMat < 3000) {
      score += kingEndgame(b,'r') - kingEndgame(b,'b');
    }
    return state.turn==='r' ? score : -score;
  }

  function statePly(state){ return (state.fullmove||1)*2 + (state.turn==='b'?1:0); }

  function rookBonus(board, side) {
    let bonus = 0;
    for (let i=0;i<90;i++){
      const p=board[i]; if(!p || X.sideOf(p)!==side || X.upper(p)!=='R') continue;
      const c=X.colOf(i), r=X.rowOf(i);
      // open file
      let pawnCount=0; for(let rr=0;rr<10;rr++){ const pp=board[X.idx(rr,c)]; if(pp && X.upper(pp)==='P') pawnCount++; }
      if (pawnCount===0) bonus+=20;
      // rook on 7th/2nd rank (invading)
      if (side==='r' && r<=2) bonus+=30;
      if (side==='b' && r>=7) bonus+=30;
    }
    return bonus;
  }
  function cannonBonus(board, side) {
    let bonus=0;
    const ek = X.findKing(board, X.enemy(side));
    for (let i=0;i<90;i++){
      const p=board[i]; if(!p||X.sideOf(p)!==side||X.upper(p)!=='C') continue;
      // cannon central
      const c=X.colOf(i); if (c>=3&&c<=5) bonus+=10;
      // cannon pointing at enemy palace area
      if (ek>=0) {
        const ec=X.colOf(ek), er=X.rowOf(ek);
        if (X.colOf(i)===ec || Math.floor(i/9)===er) bonus+=8;
      }
    }
    return bonus;
  }
  function kingEndgame(board, side){
    const k=X.findKing(board,side); if(k<0) return 0;
    const ek=X.findKing(board,X.enemy(side)); if(ek<0) return 0;
    // reward proximity of our attacking pieces (simple)
    return 0;
  }

  function mvvLva(m) {
    if (!m.captured) return 0;
    return (VAL[X.upper(m.captured)]||0) * 10 - (VAL[X.upper(m.piece)]||0)/10;
  }

  function orderMoves(state, moves, ttMove, killers, hist) {
    const scored = [];
    for (let i=0;i<moves.length;i++){
      const m=moves[i];
      let s=0;
      const u = X.moveToUcci(m);
      if (ttMove && u===ttMove) { s += 10000000; }
      else if (m.captured) { s += 100000 + mvvLva(m); }
      else {
        if (killers) {
          if (killers[0] && u===killers[0]) s += 90000;
          else if (killers[1] && u===killers[1]) s += 80000;
        }
        if (hist) s += (hist[u]||0);
        // small positional heuristic
        const t=X.upper(m.piece);
        if (t==='P') s += 5;
        if (t==='N' || t==='R' || t==='C') s += 2;
      }
      scored.push({m,s});
    }
    scored.sort((a,b)=>b.s-a.s);
    return scored.map(x=>x.m);
  }

  function cloneState(state){
    return { board: state.board.slice(), turn: state.turn, halfmove: state.halfmove, fullmove: state.fullmove,
      lastMove: state.lastMove ? {from:state.lastMove.from,to:state.lastMove.to}:null,
      dark: !!state.dark,
      hidden: state.hidden ? state.hidden.slice() : null,
      origin: state.origin ? state.origin.slice() : null };
  }

  function makeMoveFast(state, m){
    // faster than X.applyMove for search (minimal object)
    const board = state.board.slice();
    board[m.to]=board[m.from]; board[m.from]='';
    let hidden = state.hidden ? state.hidden.slice() : null;
    if (hidden) { hidden[m.to]=false; hidden[m.from]=false; }
    return { board, turn: X.enemy(state.turn), halfmove: (m.captured || X.upper(m.piece)==='P')?0:(state.halfmove||0)+1,
      fullmove: state.turn==='b'?(state.fullmove||1)+1:(state.fullmove||1),
      lastMove:{from:m.from,to:m.to}, dark:!!state.dark, hidden, origin: state.origin };
  }

  function quiesce(state, alpha, beta, ctx) {
    ctx.nodes++;
    let stand = evaluate(state);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    let moves = X.legalMoves(state).filter(m=>m.captured);
    moves = orderMoves(state, moves, null, null, null);
    for (const m of moves) {
      // delta pruning
      const capVal = VAL[X.upper(m.captured)]||0;
      if (stand + capVal + 200 < alpha) continue;
      const next = makeMoveFast(state, m);
      const score = -quiesce(next, -beta, -alpha, ctx);
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function search(state, depth, alpha, beta, ctx, ply) {
    ctx.nodes++;
    if ((ctx.nodes & 2047) === 0) {
      if (Date.now() - ctx.start > ctx.timeLimit) { ctx.stopped = true; return 0; }
    }
    if (ctx.stopped) return 0;

    const key = X.toFen(state) + '|' + (state.dark ? (state.hidden?state.hidden.map(x=>x?1:0).join(''):'') : '');
    const tt = ctx.tt[key];
    if (tt && tt.depth >= depth) {
      if (tt.flag === 0) return tt.score;
      if (tt.flag === 1 && tt.score >= beta) return tt.score;
      if (tt.flag === 2 && tt.score <= alpha) return tt.score;
    }

    const inCheck = X.inCheck(state, state.turn);
    if (inCheck) depth++; // check extension
    if (depth <= 0) return quiesce(state, alpha, beta, ctx);

    let moves = X.legalMoves(state);
    if (moves.length === 0) {
      if (inCheck) return -MATE + ply;
      return 0; // stalemate
    }

    // repetition detection (simple)
    if (ply > 0 && ctx.rep && ctx.rep[key] >= 2) return 0;

    const ttMove = tt ? tt.move : null;
    const killers = ctx.killers[ply] || [null,null];
    moves = orderMoves(state, moves, ttMove, killers, ctx.hist);

    let bestScore = -INF;
    let bestMove = null;
    let flag = 2; // upper
    const origAlpha = alpha;

    for (let i=0;i<moves.length;i++) {
      const m = moves[i];
      const next = makeMoveFast(state, m);
      let score;
      if (i === 0) {
        score = -search(next, depth-1, -beta, -alpha, ctx, ply+1);
      } else {
        // LMR-like: reduce late quiet moves
        let reduction = 0;
        if (i >= 4 && depth >= 3 && !m.captured && !inCheck) reduction = 1;
        score = -search(next, depth-1-reduction, -alpha-1, -alpha, ctx, ply+1);
        if (score > alpha && (reduction > 0 || score < beta)) {
          score = -search(next, depth-1, -beta, -alpha, ctx, ply+1);
        }
      }
      if (ctx.stopped) return 0;
      if (score > bestScore) { bestScore = score; bestMove = m; }
      if (score > alpha) { alpha = score; flag = 0; }
      if (alpha >= beta) {
        // killer/history
        if (!m.captured) {
          const u = X.moveToUcci(m);
          const k = ctx.killers[ply] || (ctx.killers[ply]=[null,null]);
          if (k[0] !== u) { k[1]=k[0]; k[0]=u; }
          ctx.hist[u] = (ctx.hist[u]||0) + depth*depth;
        }
        flag = 1;
        break;
      }
    }

    ctx.tt[key] = { depth, score: bestScore, flag, move: bestMove ? X.moveToUcci(bestMove) : null };
    // trim TT
    if (ctx.ttSize++ > 120000) { ctx.tt = {}; ctx.ttSize = 0; }
    return bestScore;
  }

  // Opening book (common openings)
  const BOOK = {
    'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR r': ['h2e2','b2e2','c3c4','g3g4','h0g2','b0c2'],
    // central cannon responses
    'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C2C4/9/RNBAKABNR b': ['h7e7','b7e7','h9g7','b9c7'],
    'rnbakabnr/9/1c4c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR b': ['h7e7','b7e7','h9g7'],
  };

  function bookMove(state) {
    if (state.dark) return null;
    const k = X.toFen(state).split(/\s+/).slice(0,2).join(' ');
    const moves = BOOK[k];
    if (!moves || !moves.length) return null;
    const legal = X.legalMoves(state);
    const picks = moves.map(u=>{ const m=X.ucciToMove(u); return m && legal.find(x=>x.from===m.from&&x.to===m.to); }).filter(Boolean);
    if (!picks.length) return null;
    const m = picks[Math.floor(Math.random()*picks.length)];
    return X.moveToUcci(m);
  }

  function bestMove(fenOrState, level, opts) {
    opts = opts || {};
    const lvl = Math.max(1, Math.min(6, level || 2));
    let state;
    if (typeof fenOrState === 'string') state = X.parseFen(fenOrState);
    else state = cloneState(fenOrState);

    // For dark state, AI plays using real board identities (state.board has real pieces) but must respect
    // hidden-movement rules. This is handled by X.legalMoves/X.pseudoMoves using state.dark+hidden.
    const legal = X.legalMoves(state);
    if (!legal.length) return { move:'', score:0, depth:0, nodes:0, pv:[], source:'Engine' };

    // Book (only normal xiangqi, early)
    if (!state.dark && (state.fullmove||1) <= 4 && lvl <= 4) {
      const bm = bookMove(state);
      if (bm) return { move: bm, score: 20, depth: 0, nodes: 0, pv:[bm], source: 'Book khai cuộc', book:true };
    }

    const maxDepth = lvl >= 6 ? 6 : lvl >= 5 ? 5 : lvl >= 4 ? 4 : lvl >= 3 ? 3 : 2;
    const timeLimit = lvl >= 5 ? 3500 : lvl >= 4 ? 1800 : lvl >= 3 ? 900 : lvl >= 2 ? 450 : 180;

    const ctx = { nodes:0, tt:{}, ttSize:0, killers:[], hist:{}, start:Date.now(), timeLimit, stopped:false, rep:{} };
    let best = null, bestScore = -INF, bestDepth = 0;
    let pvMove = null;

    // iterative deepening
    for (let depth = 1; depth <= maxDepth; depth++) {
      ctx.stopped = false;
      const ordered = orderMoves(state, legal, pvMove, null, ctx.hist);
      let localBest = null, localScore = -INF;
      let alpha = -INF, beta = INF;
      for (let i=0;i<ordered.length;i++) {
        const m = ordered[i];
        const next = makeMoveFast(state, m);
        let score = -search(next, depth-1, -beta, -alpha, ctx, 1);
        if (ctx.stopped) break;
        if (score > localScore) { localScore = score; localBest = m; }
        if (score > alpha) alpha = score;
      }
      if (ctx.stopped) break;
      if (localBest) { best = localBest; bestScore = localScore; bestDepth = depth; pvMove = X.moveToUcci(best); }
      // mate found
      if (bestScore > MATE - 100) break;
      // time check
      if (Date.now() - ctx.start > timeLimit * 0.6) break;
    }

    if (!best) best = legal[Math.floor(Math.random()*legal.length)];
    // small randomness for low levels to feel human
    if (lvl <= 2 && legal.length > 1) {
      const ordered = orderMoves(state, legal, pvMove, null, ctx.hist);
      const top = ordered.slice(0, Math.min(3, ordered.length));
      if (lvl === 1) best = top[Math.floor(Math.random()*top.length)];
      else if (Math.random() < 0.2) best = top[Math.min(1, top.length-1)];
    }

    const mv = X.moveToUcci(best);
    return { move: mv, score: Math.round(bestScore), depth: bestDepth, nodes: ctx.nodes, pv:[mv], source: 'Engine VIP (alpha-beta)' };
  }

  const API = { bestMove, evaluate, BOOK };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else global.XiangqiEngine = API;
})(typeof window !== 'undefined' ? window : globalThis);
