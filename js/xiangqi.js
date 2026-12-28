/* Luật cờ tướng (Xiangqi) + Cờ Úp (Jieqi VN) — bàn 9x10, FEN, không phụ thuộc thư viện */
(function (global) {
  'use strict';
  const START_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';
  const FILES = 'abcdefghi';
  const PIECE_CN = { K:'帥', A:'仕', B:'相', N:'傌', R:'俥', C:'炮', P:'兵', k:'將', a:'士', b:'象', n:'馬', r:'車', c:'砲', p:'卒' };
  const PIECE_VN = { K:'Tướng', A:'Sĩ', B:'Tượng', N:'Mã', R:'Xe', C:'Pháo', P:'Tốt', k:'Tướng', a:'Sĩ', b:'Tượng', n:'Mã', r:'Xe', c:'Pháo', p:'Tốt' };

  const idx = (r, c) => r * 9 + c;
  const rowOf = i => Math.floor(i / 9);
  const colOf = i => i % 9;
  const sideOf = p => (p === p.toUpperCase() ? 'r' : 'b');
  const enemy = s => (s === 'r' ? 'b' : 'r');
  const inBoard = (r, c) => r >= 0 && r < 10 && c >= 0 && c < 9;
  const inPalace = (r, c, s) => c >= 3 && c <= 5 && (s === 'r' ? (r >= 7 && r <= 9) : (r >= 0 && r <= 2));
  const ownHalf = (r, s) => (s === 'r' ? r >= 5 : r <= 4);
  const crossed = (r, s) => (s === 'r' ? r <= 4 : r >= 5);
  const upper = p => p ? p.toUpperCase() : '';
  const isRedPiece = p => p && p === p.toUpperCase();
  const toSidePiece = (t, s) => s === 'r' ? t.toUpperCase() : t.toLowerCase();

  function clone(a){ return a.slice(); }

  function parseFen(fen) {
    const parts = (fen || START_FEN).trim().split(/\s+/);
    const board = new Array(90).fill('');
    const rows = parts[0].split('/');
    rows.forEach((line, r) => {
      let c = 0;
      for (const ch of line) {
        if (/\d/.test(ch)) c += +ch;
        else if (ch !== '.') { board[idx(r, c++)] = ch; }
      }
    });
    return { board, turn: parts[1] === 'b' ? 'b' : 'r', halfmove: +(parts[4] || 0), fullmove: +(parts[5] || 1), lastMove: null };
  }

  function toFen(state) {
    let rows = [];
    for (let r = 0; r < 10; r++) {
      let s = '', empty = 0;
      for (let c = 0; c < 9; c++) {
        const p = state.board[idx(r, c)];
        if (!p) empty++;
        else { if (empty) { s += empty; empty = 0; } s += p; }
      }
      if (empty) s += empty;
      rows.push(s);
    }
    return rows.join('/') + ' ' + (state.turn === 'b' ? 'b' : 'w') + ' - - ' + (state.halfmove||0) + ' ' + (state.fullmove||1);
  }

  function squareName(i) { return FILES[colOf(i)] + (9 - rowOf(i)); }
  function nameToSquare(name) {
    if (!name || name.length < 2) return -1;
    const c = FILES.indexOf(name[0].toLowerCase());
    const r = 9 - parseInt(name[1], 10);
    return (c < 0 || r < 0 || r > 9) ? -1 : idx(r, c);
  }
  function moveToUcci(m) { return squareName(m.from) + squareName(m.to); }
  function ucciToMove(str) {
    if (!str || str.length < 4) return null;
    const from = nameToSquare(str.slice(0, 2)), to = nameToSquare(str.slice(2, 4));
    if (from < 0 || to < 0) return null;
    return { from, to };
  }

  function findKing(board, s) { return board.indexOf(s === 'r' ? 'K' : 'k'); }

  // ---- CỜ ÚP (Jieqi Vietnamese common variant) ----
  // Setup: place pieces like normal but all except kings are hidden and shuffled by side.
  // A hidden piece moves according to the "origin type" of its starting square (the piece type
  // that would be there in the standard initial setup). When it moves, it reveals its real identity.
  // After reveal it moves as its real type. Kings are never hidden.
  const START_ORIGIN = (function(){
    const st = parseFen(START_FEN); // normal start
    const o = new Array(90).fill('');
    for (let i=0;i<90;i++) if (st.board[i]) o[i] = upper(st.board[i]);
    return o;
  })();

  function makeDarkState() {
    const st = parseFen(START_FEN);
    // collect non-king pieces per side
    const red = [], black = [];
    for (let i=0;i<90;i++) {
      const p = st.board[i]; if (!p) continue;
      if (upper(p) === 'K') continue;
      if (sideOf(p) === 'r') red.push(p); else black.push(p);
    }
    // shuffle
    for (let a=red.length-1;a>0;a--){ const b=Math.floor(Math.random()*(a+1)); [red[a],red[b]]=[red[b],red[a]]; }
    for (let a=black.length-1;a>0;a--){ const b=Math.floor(Math.random()*(a+1)); [black[a],black[b]]=[black[b],black[a]]; }
    const board = new Array(90).fill('');
    const hidden = new Array(90).fill(false); // true if hidden
    let ri=0, bi=0;
    for (let i=0;i<90;i++) {
      const p = st.board[i]; if (!p) continue;
      if (upper(p) === 'K') { board[i]=p; hidden[i]=false; }
      else if (sideOf(p)==='r') { board[i]=red[ri++]; hidden[i]=true; }
      else { board[i]=black[bi++]; hidden[i]=true; }
    }
    return { board, turn:'r', halfmove:0, fullmove:1, lastMove:null, dark:true, hidden, origin: START_ORIGIN.slice() };
  }

  function isDark(state){ return !!state.dark; }
  function pieceAt(state, i){ return state.board[i] || ''; }
  function isHiddenAt(state, i){ return !!(state.dark && state.hidden && state.hidden[i] && state.board[i]); }

  // The movement type of a piece at square i: if hidden, use origin type of that square; else real type.
  function moveTypeOf(state, i){
    const p = state.board[i]; if (!p) return '';
    if (isHiddenAt(state, i)) return state.origin[i] || upper(p);
    return upper(p);
  }

  function pseudoMoves(board, s, stateForDark) {
    // stateForDark: if provided and dark, use dark movement rules
    const st = stateForDark;
    const moves = [];
    const add = (from, r, c) => {
      if (!inBoard(r, c)) return;
      const to = idx(r, c), target = board[to];
      if (target && sideOf(target) === s) return;
      moves.push({ from, to, piece: board[from], captured: target || '' });
    };
    for (let i = 0; i < 90; i++) {
      const p = board[i];
      if (!p || sideOf(p) !== s) continue;
      const r = rowOf(i), c = colOf(i);
      const t = (st && isDark(st)) ? moveTypeOf(st, i) : upper(p);
      const hidden = st && isHiddenAt(st, i);

      if (t === 'K') {
        [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dr,dc])=>{
          const nr=r+dr,nc=c+dc; if (inPalace(nr,nc,s)) add(i,nr,nc);
        });
        // flying general: only if both kings revealed/real (kings are never hidden)
        const ek = findKing(board, enemy(s));
        if (ek >= 0 && colOf(ek) === c) {
          let blocked=false; const r1=Math.min(r,rowOf(ek))+1, r2=Math.max(r,rowOf(ek));
          for (let rr=r1; rr<r2; rr++) if (board[idx(rr,c)]) { blocked=true; break; }
          if (!blocked) moves.push({ from:i, to:ek, piece:p, captured:board[ek] });
        }
      } else if (t === 'A') {
        // In cờ úp, a hidden advisor (origin is A) moves like advisor but in VN jieqi
        // hidden advisor can move within palace diagonals? Standard: hidden piece moves by origin type.
        // BUT in Vietnamese cờ úp, sĩ/tượng khi còn úp đi theo luật của vị trí gốc (sĩ đi chéo 1 ô trong cung).
        // Some variants allow hidden advisor/elephant to cross river; to be safe and common: follow origin movement rule.
        // Common VN cờ úp: quân úp đi theo luật quân cờ tại vị trí đó lúc đầu.
        // So advisor origin: diagonal 1 step, restricted to palace (like normal advisor) — that's origin rule.
        // However many apps allow úp sĩ/tượng đi khắp bàn theo đường chéo (more fun). We'll implement the
        // widely accepted online rule: hidden piece uses origin piece's movement pattern but WITHOUT palace/river restriction
        // EXCEPT king. Revealed piece uses normal rule.
        // This matches ZingPlay cờ úp behavior.
        if (hidden) {
          [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([dr,dc])=>{ const nr=r+dr,nc=c+dc; if (inBoard(nr,nc)) add(i,nr,nc); });
        } else {
          [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([dr,dc])=>{ const nr=r+dr,nc=c+dc; if (inPalace(nr,nc,s)) add(i,nr,nc); });
        }
      } else if (t === 'B') {
        if (hidden) {
          [[2,2],[2,-2],[-2,2],[-2,-2]].forEach(([dr,dc])=>{
            const nr=r+dr,nc=c+dc; if (!inBoard(nr,nc)) return;
            const eye = board[idx(r+dr/2,c+dc/2)]; if (eye) return; // blocked eye
            add(i,nr,nc);
          });
        } else {
          [[2,2],[2,-2],[-2,2],[-2,-2]].forEach(([dr,dc])=>{
            const nr=r+dr,nc=c+dc; if (!inBoard(nr,nc)) return;
            if (!ownHalf(nr,s)) return;
            const eye = board[idx(r+dr/2,c+dc/2)]; if (eye) return;
            add(i,nr,nc);
          });
        }
      } else if (t === 'N') {
        const horse = [[2,1,1,0],[2,-1,1,0],[-2,1,-1,0],[-2,-1,-1,0],[1,2,0,1],[1,-2,0,-1],[-1,2,0,1],[-1,-2,0,-1]];
        for (const [dr,dc,lr,lc] of horse) {
          const legR=r+lr, legC=c+lc;
          if (!inBoard(legR,legC) || board[idx(legR,legC)]) continue;
          add(i, r+dr, c+dc);
        }
      } else if (t === 'R') {
        for (const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          let nr=r+dr,nc=c+dc;
          while (inBoard(nr,nc)) {
            const to=idx(nr,nc), target=board[to];
            if (!target) { moves.push({from:i,to,piece:p,captured:''}); }
            else { if (sideOf(target)!==s) moves.push({from:i,to,piece:p,captured:target}); break; }
            nr+=dr; nc+=dc;
          }
        }
      } else if (t === 'C') {
        for (const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          let nr=r+dr,nc=c+dc, screen=false;
          while (inBoard(nr,nc)) {
            const to=idx(nr,nc), target=board[to];
            if (!screen) {
              if (!target) moves.push({from:i,to,piece:p,captured:''});
              else screen=true;
            } else {
              if (target) { if (sideOf(target)!==s) moves.push({from:i,to,piece:p,captured:target}); break; }
            }
            nr+=dr; nc+=dc;
          }
        }
      } else if (t === 'P') {
        if (hidden) {
          // hidden pawn (origin pawn) moves like a pawn that hasn't crossed? in VN cờ úp it moves forward only until revealed?
          // Common rule: moves by origin piece rule. Origin pawn at home side moves forward; after crossing? but origin is fixed.
          // Simpler common rule: hidden soldier moves forward 1; once crossed river also sideways - same as normal pawn based on position.
          const fwd = s==='r' ? -1 : 1;
          add(i, r+fwd, c);
          if (crossed(r,s)) { add(i,r,c-1); add(i,r,c+1); }
        } else {
          const fwd = s==='r' ? -1 : 1;
          add(i, r+fwd, c);
          if (crossed(r,s)) { add(i,r,c-1); add(i,r,c+1); }
        }
      }
    }
    return moves;
  }

  function applyMove(state, m) {
    const board = clone(state.board);
    const moving = board[m.from];
    board[m.to] = moving;
    board[m.from] = '';
    let hidden = state.hidden ? state.hidden.slice() : null;
    let origin = state.origin ? state.origin.slice() : null;
    // reveal moving piece if hidden
    if (hidden) {
      if (hidden[m.from]) hidden[m.from] = false;
      // captured piece removed anyway
      hidden[m.to] = hidden[m.from]; // destination takes moving piece's hidden state (now false)
      hidden[m.from] = false;
    }
    const next = {
      board,
      turn: enemy(state.turn),
      halfmove: (m.captured || upper(moving) === 'P') ? 0 : (state.halfmove||0) + 1,
      fullmove: state.turn === 'b' ? (state.fullmove||1) + 1 : (state.fullmove||1),
      lastMove: { from: m.from, to: m.to }
    };
    if (state.dark) { next.dark = true; next.hidden = hidden; next.origin = origin; }
    return next;
  }

  function inCheck(state, s) {
    const k = findKing(state.board, s);
    if (k < 0) return true;
    const opp = enemy(s);
    // Generate opponent pseudo moves (respect dark rules for movement)
    const moves = pseudoMoves(state.board, opp, state.dark ? state : null);
    return moves.some(m => m.to === k);
  }

  function kingsFacing(state) {
    const rk = findKing(state.board, 'r');
    const bk = findKing(state.board, 'b');
    if (rk < 0 || bk < 0) return false;
    if (colOf(rk) !== colOf(bk)) return false;
    const c = colOf(rk);
    const r1 = Math.min(rowOf(rk), rowOf(bk)) + 1;
    const r2 = Math.max(rowOf(rk), rowOf(bk));
    for (let r = r1; r < r2; r++) if (state.board[idx(r,c)]) return false;
    return true;
  }

  function legalMoves(state) {
    const s = state.turn;
    const pseudo = pseudoMoves(state.board, s, state.dark ? state : null);
    return pseudo.filter(m => {
      const next = applyMove(state, m);
      // must not leave own king in check and must not create flying generals
      if (kingsFacing(next)) return false;
      return !inCheck(next, s);
    });
  }

  function isCheckmate(state) {
    return inCheck(state, state.turn) && legalMoves(state).length === 0;
  }
  function isStalemate(state) {
    return !inCheck(state, state.turn) && legalMoves(state).length === 0;
  }

  function winner(state) {
    if (isCheckmate(state) || isStalemate(state)) return enemy(state.turn);
    // king captured? shouldn't happen with legal moves, but safety
    if (findKing(state.board,'r') < 0) return 'b';
    if (findKing(state.board,'b') < 0) return 'r';
    return null;
  }

  // For dark mode: make a "search state" where hidden pieces are treated as revealed? 
  // For AI we need to be able to evaluate. We'll provide a reveal-all view for evaluation.
  function revealAll(state) {
    if (!state.dark) return state;
    const hidden = new Array(90).fill(false);
    return { ...state, hidden };
  }

  const API = {
    START_FEN, PIECE_CN, PIECE_VN, FILES,
    idx, rowOf, colOf, sideOf, enemy, inBoard, inPalace, ownHalf, crossed, upper,
    parseFen, toFen, squareName, nameToSquare, moveToUcci, ucciToMove,
    findKing, pseudoMoves, applyMove, inCheck, kingsFacing, legalMoves,
    isCheckmate, isStalemate, winner,
    makeDarkState, isDark, isHiddenAt, moveTypeOf, revealAll
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else global.Xiangqi = API;
})(typeof window !== 'undefined' ? window : globalThis);
