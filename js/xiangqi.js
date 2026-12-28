/* Luật cờ tướng (Xiangqi) — bàn 9x10, FEN + UCCI, không phụ thuộc thư viện */
(function (global) {
  'use strict';
  const START_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';
  const FILES = 'abcdefghi';
  const PIECE_CN = {
    K:'帥', A:'仕', B:'相', N:'傌', R:'俥', C:'炮', P:'兵',
    k:'將', a:'士', b:'象', n:'馬', r:'車', c:'砲', p:'卒'
  };

  const idx = (r, c) => r * 9 + c;
  const rowOf = i => Math.floor(i / 9);
  const colOf = i => i % 9;
  const sideOf = p => (p === p.toUpperCase() ? 'r' : 'b');
  const enemy = s => (s === 'r' ? 'b' : 'r');
  const inBoard = (r, c) => r >= 0 && r < 10 && c >= 0 && c < 9;
  const inPalace = (r, c, s) => c >= 3 && c <= 5 && (s === 'r' ? r >= 7 && r <= 9 : r <= 2);
  const ownHalf = (r, s) => (s === 'r' ? r >= 5 : r <= 4);
  const crossed = (r, s) => (s === 'r' ? r <= 4 : r >= 5);

  function parseFen(fen) {
    const parts = (fen || START_FEN).trim().split(/\s+/);
    const board = new Array(90).fill('');
    parts[0].split('/').forEach((line, r) => {
      let c = 0;
      for (const ch of line) {
        if (/\d/.test(ch)) c += +ch;
        else if (ch !== '.') board[idx(r, c++)] = ch;
      }
    });
    return {
      board,
      turn: parts[1] === 'b' ? 'b' : (parts[1] === 'w' ? 'r' : (parts[1] || 'r')),
      halfmove: +(parts[4] || 0),
      fullmove: +(parts[5] || 1)
    };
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
    return rows.join('/') + ' ' + (state.turn === 'b' ? 'b' : 'w') + ' - - ' + state.halfmove + ' ' + state.fullmove;
  }

  function squareName(i) {
    return FILES[colOf(i)] + (9 - rowOf(i));
  }

  function nameToSquare(name) {
    if (!name || name.length < 2) return -1;
    const c = FILES.indexOf(name[0].toLowerCase());
    const r = 9 - parseInt(name[1], 10);
    return (c < 0 || r < 0 || r > 9) ? -1 : idx(r, c);
  }

  function moveToUcci(m) {
    return squareName(m.from) + squareName(m.to);
  }

  function ucciToMove(str) {
    if (!str || str.length < 4) return null;
    return { from: nameToSquare(str.slice(0, 2)), to: nameToSquare(str.slice(2, 4)) };
  }

  function findKing(board, s) {
    const k = s === 'r' ? 'K' : 'k';
    return board.indexOf(k);
  }

  function pseudoMoves(board, s) {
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
      const r = rowOf(i), c = colOf(i), t = p.toUpperCase();

      if (t === 'K') {
        [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dr, dc]) => {
          const nr = r + dr, nc = c + dc;
          if (inPalace(nr, nc, s)) add(i, nr, nc);
        });
        // Tướng đối diện (bay tướng)
        const ek = findKing(board, enemy(s));
        if (ek >= 0 && colOf(ek) === c) {
          let blocked = false;
          for (let rr = Math.min(r, rowOf(ek)) + 1; rr < Math.max(r, rowOf(ek)); rr++) {
            if (board[idx(rr, c)]) { blocked = true; break; }
          }
          if (!blocked) moves.push({ from: i, to: ek, piece: p, captured: board[ek] });
        }
      } else if (t === 'A') {
        [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([dr, dc]) => {
          if (inPalace(r + dr, c + dc, s)) add(i, r + dr, c + dc);
        });
      } else if (t === 'B') {
        [[2,2],[2,-2],[-2,2],[-2,-2]].forEach(([dr, dc]) => {
          const nr = r + dr, nc = c + dc;
          if (inBoard(nr, nc) && ownHalf(nr, s) && !board[idx(r + dr / 2, c + dc / 2)]) add(i, nr, nc);
        });
      } else if (t === 'N') {
        const horse = [
          [1,2,1,0],[1,-2,1,0],[-1,2,-1,0],[-1,-2,-1,0],
          [2,1,0,1],[2,-1,0,-1],[-2,1,0,1],[-2,-1,0,-1]
        ];
        for (const [dr, dc, lr, lc] of horse) {
          if (inBoard(r + lr, c + lc) && !board[idx(r + lr, c + lc)]) add(i, r + dr, c + dc);
        }
      } else if (t === 'R' || t === 'C') {
        for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          let nr = r + dr, nc = c + dc, screen = false;
          while (inBoard(nr, nc)) {
            const to = idx(nr, nc), target = board[to];
            if (!screen) {
              if (!target) moves.push({ from: i, to, piece: p, captured: '' });
              else {
                if (t === 'R' && sideOf(target) !== s) moves.push({ from: i, to, piece: p, captured: target });
                screen = true;
              }
            } else if (target) {
              if (t === 'C' && sideOf(target) !== s) moves.push({ from: i, to, piece: p, captured: target });
              break;
            }
            nr += dr; nc += dc;
          }
        }
      } else if (t === 'P') {
        const fwd = s === 'r' ? -1 : 1;
        add(i, r + fwd, c);
        if (crossed(r, s)) { add(i, r, c - 1); add(i, r, c + 1); }
      }
    }
    return moves;
  }

  function applyMove(state, m) {
    const board = state.board.slice();
    board[m.to] = board[m.from];
    board[m.from] = '';
    return {
      board,
      turn: enemy(state.turn),
      halfmove: (m.captured || board[m.to].toUpperCase() === 'P') ? 0 : state.halfmove + 1,
      fullmove: state.turn === 'b' ? state.fullmove + 1 : state.fullmove,
      lastMove: { from: m.from, to: m.to }
    };
  }

  function inCheck(state, s) {
    const k = findKing(state.board, s);
    if (k < 0) return true;
    const opp = pseudoMoves(state.board, enemy(s));
    return opp.some(m => m.to === k);
  }

  function legalMoves(state) {
    const s = state.turn;
    return pseudoMoves(state.board, s).filter(m => {
      const next = applyMove(state, m);
      return !inCheck(next, s);
    });
  }

  const API = {
    START_FEN, PIECE_CN, idx, rowOf, colOf, sideOf, enemy, inPalace, ownHalf, crossed, findKing,
    parseFen, toFen, squareName, nameToSquare, moveToUcci, ucciToMove,
    findKing, pseudoMoves, applyMove, inCheck, legalMoves
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else global.Xiangqi = API;
})(typeof window !== 'undefined' ? window : globalThis);
