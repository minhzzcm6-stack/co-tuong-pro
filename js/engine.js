/* Engine tối giản chạy trong trình duyệt (dùng cho bản thử Windows) + kho khai cuộc */
(function (global) {
  'use strict';
  const X = global.Xiangqi || (typeof require !== 'undefined' ? require('./xiangqi.js') : null);
  const VAL = { K:10000, R:900, C:450, N:400, B:200, A:200, P:100 };

  // Kho khai cuộc phổ biến theo biến UCCI (中炮, 仙人指路, 飞相局, 起马, 屏风马, 顺手炮…)
  const LINES = [
    ['h2e2', ['h9g7','h7e7','b7e7','c9c7']],
    ['b2e2', ['h9g7','h7e7','b7e7']],
    ['e2e3', ['h9g7','h7e7','c9c7']],
    ['g0e2', ['h9g7','b7e7']],
    ['h0g2', ['h9g7','h7e7']]
  ];
  const BOOK = {};
  function keyOf(fen) { return fen.trim().split(/\s+/).slice(0, 2).join(' '); }
  for (const [first, replies] of LINES) {
    const st1 = X.applyMove(X.parseFen(X.START_FEN), X.ucciToMove(first));
    BOOK[keyOf(X.START_FEN)] = BOOK[keyOf(X.START_FEN)] || [];
    BOOK[keyOf(X.START_FEN)].push(first);
    BOOK[keyOf(X.toFen(st1))] = replies;
  }

  function evaluate(state) {
    let score = 0;
    const b = state.board;
    for (let i = 0; i < 90; i++) {
      const p = b[i]; if (!p) continue;
      const r = X.rowOf(i), c = X.colOf(i), s = X.sideOf(p), t = p.toUpperCase();
      let v = VAL[t] || 0;
      if (t === 'P') {
        const adv = s === 'r' ? 9 - r : r;
        v += adv * 12 + (X.crossed(r, s) ? 60 : 0);
        v += (4 - Math.abs(4 - c)) * 3;
      } else if (t === 'N' || t === 'C') {
        v += (4 - Math.abs(4 - c)) * 4;
        const adv = s === 'r' ? 9 - r : r;
        v += adv * 2;
      } else if (t === 'R') {
        const adv = s === 'r' ? 9 - r : r;
        v += adv * 3;
      } else if (t === 'B' || t === 'A') {
        v += (c === 4 ? 8 : 0);
      }
      score += s === 'r' ? v : -v;
    }
    return state.turn === 'r' ? score : -score;
  }

  function orderMoves(state, moves, ttMove) {
    return moves.map(m => {
      let s = 0;
      if (ttMove && X.moveToUcci(m) === ttMove) s += 100000;
      if (m.captured) s += 10000 + (VAL[m.captured.toUpperCase()] || 0) * 10 - (VAL[m.piece.toUpperCase()] || 0);
      return { m, s };
    }).sort((a, b) => b.s - a.s).map(x => x.m);
  }

  function search(state, depth, alpha, beta, ctx) {
    ctx.nodes++;
    if (depth <= 0 || state.halfmove >= 100) return evaluate(state);
    const moves = orderMoves(state, X.legalMoves(state), ctx.ttMove);
    if (!moves.length) return -90000 + (10 - depth);
    let best = -Infinity;
    for (const m of moves) {
      const next = X.applyMove(state, m);
      const v = -search(next, depth - 1, -beta, -alpha, ctx);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  function bestMove(fen, level) {
    const lvl = Math.max(1, Math.min(4, level || 2));
    const state = X.parseFen(fen);
    const book = BOOK[keyOf(fen)];
    const legal = X.legalMoves(state);
    if (book && book.length && lvl <= 3) {
      const picks = book.filter(mv => {
        const p = X.ucciToMove(mv);
        return legal.some(m => m.from === p.from && m.to === p.to);
      });
      if (picks.length) {
        const mv = picks[Math.floor(Math.random() * picks.length)];
        return { move: mv, score: 0, depth: 0, nodes: 0, pv: [mv], source: 'Kho khai cuộc (Web)', book: true };
      }
    }
    const depth = lvl >= 4 ? 3 : lvl >= 2 ? 2 : 1;
    const ctx = { nodes: 0, ttMove: null };
    let best = null, bestScore = -Infinity;
    const moves = orderMoves(state, legal, null);
    for (const m of moves) {
      const next = X.applyMove(state, m);
      const v = -search(next, depth - 1, -Infinity, Infinity, ctx);
      if (v > bestScore) { bestScore = v; best = m; }
    }
    if (!best) return { move: '', score: 0, depth, nodes: ctx.nodes, pv: [], source: 'Trình duyệt' };
    const mv = X.moveToUcci(best);
    return {
      move: mv, score: bestScore, depth, nodes: ctx.nodes, pv: [mv],
      source: 'Engine trình duyệt (bản thử Windows)'
    };
  }

  const API = { bestMove, evaluate, BOOK, LINES };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else global.XiangqiEngine = API;
})(typeof window !== 'undefined' ? window : globalThis);
