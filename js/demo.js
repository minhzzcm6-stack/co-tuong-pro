/* Giao diện bàn cờ thử: chạy engine trình duyệt hoặc gọi server Termux / Windows */
(function () {
  'use strict';
  const X = window.Xiangqi, E = window.XiangqiEngine;
  const canvas = document.getElementById('board');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const els = {};
  ['mode','level','player','serverUrl','upMode','status','kv','moves','hint','btnNew','btnUndo','btnHint','btnRefresh','btnFallback','btnCheck']
    .forEach(id => els[id] = document.getElementById(id));

  const cfg = window.DEMO_CONFIG || {};
  const LS_URL = 'cogiare_server_url';
  els.serverUrl.value = localStorage.getItem(LS_URL) || cfg.defaultServer || 'http://localhost:8080';
  els.mode.value = cfg.demoMode === 'server' ? 'server' : 'browser';
  if (cfg.demoUp) document.getElementById('upRow').style.display = '';

  let state = X.parseFen(X.START_FEN);
  let selected = -1, legal = [], history = [], thinking = false;
  let revealed = new Set();
  let lastResult = null;

  function humanSide() { return els.player.value === 'b' ? 'b' : 'r'; }
  function aiSide() { return X.enemy(humanSide()); }
  function hiddenEnabled() { return cfg.demoUp && els.upMode && els.upMode.checked; }
  function isHidden(i) {
    return hiddenEnabled() && state.board[i] && X.sideOf(state.board[i]) === aiSide() && !revealed.has(i);
  }

  function setKV(list) {
    els.kv.innerHTML = list.map(([k, v]) => `<div class="kv"><span>${k}</span><strong>${v}</strong></div>`).join('');
  }

  function setStatus(text, cls) {
    els.status.innerHTML = `<span class="dot ${cls || ''}"></span>${text}`;
  }

  function addMoveLog(mv, note) {
    const span = document.createElement('div');
    span.textContent = (history.length % 2 ? '' : Math.ceil(history.length / 2) + '. ') + mv + (note ? '  ' + note : '');
    els.moves.appendChild(span);
    els.moves.scrollTop = els.moves.scrollHeight;
  }

  function draw() {
    const W = canvas.clientWidth || 360, H = Math.round(W * 10 / 9);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const m = Math.max(24, W * 0.065), dx = (W - 2 * m) / 8, dy = (H - 2 * m) / 9;
    const xy = i => ({ x: m + X.colOf(i) * dx, y: m + X.rowOf(i) * dy });

    // nền bàn cờ
    ctx.fillStyle = '#eacb92'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#7a5428'; ctx.lineWidth = 1.2;
    for (let r = 0; r < 10; r++) {
      ctx.beginPath(); ctx.moveTo(m, m + r * dy); ctx.lineTo(W - m, m + r * dy); ctx.stroke();
    }
    for (let c = 0; c < 9; c++) {
      ctx.beginPath(); ctx.moveTo(m + c * dx, m); ctx.lineTo(m + c * dx, m + 4 * dy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(m + c * dx, m + 5 * dy); ctx.lineTo(m + c * dx, m + 9 * dy); ctx.stroke();
    }
    // cung tướng
    [[0,2],[7,9]].forEach(([r1, r2]) => {
      const y1 = m + r1 * dy, y2 = m + r2 * dy, x1 = m + 3 * dx, x2 = m + 5 * dx;
      ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.moveTo(x2, y1); ctx.lineTo(x1, y2);
      ctx.stroke();
    });
    // sông
    ctx.save();
    ctx.fillStyle = '#8b6230'; ctx.font = `bold ${Math.max(12, W * 0.045)}px serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('楚 河          漢 界', W / 2, m + 4.5 * dy);
    ctx.restore();
    // điểm đặt quân tướng/binh
    ctx.fillStyle = '#7a5428';
    for (const [r, c] of [[2,1],[2,7],[3,0],[3,2],[3,4],[3,6],[3,8],[6,0],[6,2],[6,4],[6,6],[6,8],[7,1],[7,7]]) {
      const x = m + c * dx, y = m + r * dy;
      if (c > 0 && c < 8) {
        [[-1,-1],[-1,1],[1,-1],[1,1]].forEach(([sx, sy]) => {
          ctx.beginPath(); ctx.moveTo(x + sx * 5, y + sy * 2); ctx.lineTo(x + sx * 10, y + sy * 2);
          ctx.moveTo(x + sx * 2, y + sy * 5); ctx.lineTo(x + sx * 2, y + sy * 10); ctx.stroke();
        });
      }
    }
    // nước đi gần nhất
    if (state.lastMove) {
      [state.lastMove.from, state.lastMove.to].forEach(i => {
        const p = xy(i);
        ctx.strokeStyle = '#e5484d'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(dx, dy) * 0.48, 0, Math.PI * 2); ctx.stroke();
      });
    }
    // ô được chọn + nước đi hợp lệ
    if (selected >= 0) {
      const p = xy(selected);
      ctx.fillStyle = 'rgba(240,181,74,.45)';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(dx, dy) * 0.48, 0, Math.PI * 2); ctx.fill();
      legal.forEach(m => {
        const q = xy(m.to);
        ctx.fillStyle = m.captured ? 'rgba(229,72,77,.55)' : 'rgba(46,204,113,.55)';
        ctx.beginPath(); ctx.arc(q.x, q.y, Math.min(dx, dy) * (m.captured ? 0.45 : 0.2), 0, Math.PI * 2); ctx.fill();
      });
    }
    // quân cờ
    const R = Math.min(dx, dy) * 0.43;
    for (let i = 0; i < 90; i++) {
      const p = state.board[i]; if (!p) continue;
      const q = xy(i), red = X.sideOf(p) === 'r', hidden = isHidden(i);
      ctx.beginPath(); ctx.arc(q.x, q.y, R, 0, Math.PI * 2);
      ctx.fillStyle = hidden ? '#3a1c1c' : '#f8ecd3';
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = hidden ? '#e5484d' : (red ? '#c0392b' : '#1c2530');
      ctx.stroke();
      if (!hidden) {
        ctx.beginPath(); ctx.arc(q.x, q.y, R * 0.82, 0, Math.PI * 2);
        ctx.lineWidth = 1; ctx.strokeStyle = red ? '#c0392b' : '#1c2530'; ctx.stroke();
      }
      ctx.fillStyle = hidden ? '#f0b54a' : (red ? '#c0392b' : '#17202b');
      ctx.font = `bold ${R * 1.05}px "Noto Serif", "Times New Roman", serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(hidden ? '?' : X.PIECE_CN[p], q.x, q.y + 1);
    }
  }

  function pieceName(p) { return X.PIECE_CN[p] || p; }

  function doMove(m, note) {
    const uc = X.moveToUcci(m);
    const side = state.turn;
    const cap = m.captured;
    state = X.applyMove(state, m);
    history.push(uc);
    selected = -1; legal = [];
    addMoveLog(uc, side === aiSide() && hiddenEnabled() ? `[lộ ${pieceName(m.piece)}]` : (cap ? `ăn ${pieceName(cap)}` : ''));
    draw();
    updateInfo();
    if (X.legalMoves(state).length === 0) {
      setStatus(side === 'r' ? 'Đen thắng (Đỏ bị chiếu hết)' : 'Đỏ thắng (Đen bị chiếu hết)', 'on');
      setKV([['Kết quả', side === 'r' ? 'Đen thắng' : 'Đỏ thắng'], ['Số nước', history.length]]);
      return;
    }
    if (state.turn === aiSide()) setTimeout(aiTurn, 180);
  }

  function updateInfo() {
    const turn = state.turn === 'r' ? 'Đỏ' : 'Đen';
    setStatus(`Lượt ${turn}${thinking ? ' · AI đang tính…' : ' · Bạn đi'}${X.inCheck(state, state.turn) ? ' · CHIẾU!' : ''}`, thinking ? '' : 'on');
    const last = lastResult || {};
    setKV([
      ['Lượt', turn],
      ['Nền tính', els.mode.value === 'server' ? 'Server Termux / Windows' : 'Trình duyệt'],
      ['Điểm đánh giá', last.score !== undefined ? (last.score > 0 ? '+' : '') + last.score : '—'],
      ['Độ sâu / nút', last.depth !== undefined ? `${last.depth} / ${last.nodes}` : '—'],
      ['Nước máy gợi ý', last.move || '—']
    ]);
  }

  async function serverHealth(silent) {
    const url = els.serverUrl.value.trim().replace(/\/+$/, '');
    if (!url) return;
    try {
      const r = await fetch(url + '/health', { signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      els.hint.innerHTML = `Server kết nối <b style="color:#2ecc71">OK</b> · ${j.engine || 'Engine'}${j.book ? ' · có kho book' : ''}`;
      return true;
    } catch (e) {
      if (!silent) els.hint.innerHTML = `Chưa kết nối được server (<code>${url}</code>). Xem hướng dẫn mở Termux bên dưới.`;
      return false;
    }
  }

  async function aiTurn() {
    thinking = true; updateInfo();
    const fen = X.toFen(state);
    const level = +els.level.value;
    try {
      let res;
      if (els.mode.value === 'server') {
        const url = els.serverUrl.value.trim().replace(/\/+$/, '');
        const r = await fetch(url + '/bestmove', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fen, level, mode: 'up' }),
          signal: AbortSignal.timeout(15000)
        });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        res = await r.json();
        if (!res.move) throw new Error('Server không trả nước đi');
      } else {
        res = E.bestMove(fen, level);
      }
      lastResult = res;
      const m = X.ucciToMove(res.move);
      const legal = X.legalMoves(state);
      const found = legal.find(x => x.from === m.from && x.to === m.to);
      if (!found) throw new Error('Nước đi không hợp lệ: ' + res.move);
      thinking = false;
      doMove(found, res.book ? '[book]' : '');
    } catch (e) {
      thinking = false;
      setStatus('Lỗi: ' + e.message, 'err');
      els.hint.innerHTML = `Không lấy được nước từ server. Bấm <b>Chạy bằng trình duyệt</b> để thử ngay, hoặc kiểm tra lại địa chỉ server / HTTPS tunnel.`;
      updateInfo();
    }
  }

  canvas.addEventListener('click', ev => {
    if (thinking || state.turn !== humanSide()) return;
    const rect = canvas.getBoundingClientRect();
    const W = rect.width, H = rect.height, m = Math.max(24, W * 0.065);
    const dx = (W - 2 * m) / 8, dy = (H - 2 * m) / 9;
    const px = (ev.clientX - rect.left) * (canvas.clientWidth / rect.width);
    const py = (ev.clientY - rect.top) * (canvas.clientHeight / rect.height);
    let best = -1, bd = 1e9;
    for (let i = 0; i < 90; i++) {
      const x = m + X.colOf(i) * dx, y = m + X.rowOf(i) * dy;
      const d = Math.hypot(px - x, py - y);
      if (d < bd) { bd = d; best = i; }
    }
    if (bd > Math.min(dx, dy) * 0.55) return;
    const p = state.board[best];
    if (selected >= 0) {
      const mv = legal.find(m2 => m2.to === best);
      if (mv) { doMove(mv); return; }
    }
    if (p && X.sideOf(p) === humanSide()) {
      selected = best;
      legal = X.legalMoves(state).filter(m2 => m2.from === best);
    } else { selected = -1; legal = []; }
    draw();
  });

  els.btnNew.addEventListener('click', () => {
    state = X.parseFen(X.START_FEN); selected = -1; legal = []; history = [];
    revealed = new Set(); lastResult = null; els.moves.innerHTML = '';
    els.hint.innerHTML = cfg.demoMode === 'server'
      ? 'Server tính nước trên điện thoại/Windows; trình duyệt chỉ gửi FEN. Nếu web dùng HTTPS, cần địa chỉ <code>https://…</code> (Cloudflare Tunnel).'
      : 'Engine chạy ngay trong trình duyệt để bạn thử luật & giao diện.';
    draw(); updateInfo();
    if (els.mode.value === 'server') serverHealth();
    if (state.turn === aiSide()) setTimeout(aiTurn, 250);
  });
  els.btnUndo.addEventListener('click', () => {
    if (history.length < 2 || thinking) return;
    let s = X.parseFen(X.START_FEN);
    for (let i = 0; i < history.length - 2; i++) s = X.applyMove(s, X.ucciToMove(history[i]));
    state = s; history = history.slice(0, -2);
    els.moves.innerHTML = ''; history.forEach((u, i) => addMoveLog(u));
    selected = -1; legal = []; lastResult = null; draw(); updateInfo();
  });
  els.btnHint.addEventListener('click', async () => {
    if (thinking) return;
    thinking = true; setStatus('Đang tính gợi ý…', '');
    try {
      const res = els.mode.value === 'server'
        ? await (await fetch(els.serverUrl.value.trim().replace(/\/+$/, '') + '/bestmove', {
            method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({ fen: X.toFen(state), level: +els.level.value }),
            signal: AbortSignal.timeout(15000)
          })).json()
        : E.bestMove(X.toFen(state), +els.level.value);
      lastResult = res;
      const mv = X.ucciToMove(res.move);
      const q = X.squareName(mv.from) + ' → ' + X.squareName(mv.to);
      selected = mv.from; legal = X.legalMoves(state).filter(m => m.from === mv.from);
      els.hint.innerHTML = `Gợi ý: <b>${q}</b> (${res.move}) · điểm ${res.score} · ${res.source}`;
      draw();
    } catch (e) { els.hint.innerHTML = 'Không lấy được gợi ý: ' + e.message; }
    thinking = false; updateInfo();
  });
  els.btnRefresh.addEventListener('click', () => {
    localStorage.setItem(LS_URL, els.serverUrl.value.trim());
    serverHealth();
  });
  els.btnFallback.addEventListener('click', () => { els.mode.value = 'browser'; updateInfo(); });
  [els.mode, els.player, els.upMode].forEach(el => el && el.addEventListener('change', () => {
    selected = -1; legal = []; revealed = new Set();
    draw(); updateInfo();
    if (els.mode.value === 'server') serverHealth(true);
    if (state.turn === aiSide()) setTimeout(aiTurn, 200);
  }));
  els.btnCheck.addEventListener('click', () => {
    setStatus(X.inCheck(state, state.turn) ? `Đang CHIẾU ${state.turn === 'r' ? 'Đỏ' : 'Đen'}!` : 'Không bị chiếu', 'on');
  });

  window.addEventListener('resize', draw);
  els.hint.innerHTML = cfg.demoMode === 'server'
    ? 'Server tính nước trên điện thoại/Windows; trình duyệt chỉ gửi FEN. Nếu web dùng HTTPS, cần địa chỉ <code>https://…</code> (Cloudflare Tunnel).'
    : 'Engine chạy ngay trong trình duyệt để bạn thử luật & giao diện. Có thể đổi sang chế độ Server Termux để thử máy chủ.';
  draw(); updateInfo();
  if (els.mode.value === 'server') serverHealth();
  if (state.turn === aiSide()) setTimeout(aiTurn, 250);
})();
