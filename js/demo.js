/* Giao diện bàn cờ: cờ tướng + cờ úp, engine trình duyệt hoặc server Termux/Windows */
(function () {
  'use strict';
  const X = window.Xiangqi, E = window.XiangqiEngine;
  const canvas = document.getElementById('board');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const els = {};
  ['mode','level','player','serverUrl','upMode','status','kv','moves','hint','btnNew','btnUndo','btnHint','btnRefresh','btnFallback','btnCheck','skin','btnFlip','btnRules','btnShare']
    .forEach(id => els[id] = document.getElementById(id));

  const cfg = window.DEMO_CONFIG || {};
  const LS_URL = 'cogiare_server_url';
  const LS_SKIN = 'cogiare_board_skin';
  if (els.serverUrl) els.serverUrl.value = localStorage.getItem(LS_URL) || cfg.defaultServer || 'http://localhost:8080';
  if (els.mode) els.mode.value = cfg.demoMode === 'server' ? 'server' : 'browser';
  const upRow = document.getElementById('upRow');
  if (cfg.demoUp && upRow) upRow.style.display = '';

  const SKINS = {
    go:    { name:'Gỗ cổ điển', bg:'#eacb92', line:'#7a5428', river:'#8b6230', piece:'#f8ecd3', pieceBorderR:'#c0392b', pieceBorderB:'#1c2530', textR:'#c0392b', textB:'#17202b', dot:'#7a5428', sel:'rgba(240,181,74,.45)', last:'#e5484d', move:'rgba(46,204,113,.55)', cap:'rgba(229,72,77,.55)', hidden:'#5b3a2a', hiddenText:'#f0b54a' },
    xanh:  { name:'Xanh ngọc',  bg:'#d7ead8', line:'#2f6b4f', river:'#2f6b4f', piece:'#f7f5e8', pieceBorderR:'#c0392b', pieceBorderB:'#1f3a2f', textR:'#c0392b', textB:'#173126', dot:'#2f6b4f', sel:'rgba(255,215,100,.45)', last:'#d35400', move:'rgba(39,174,96,.55)', cap:'rgba(231,76,60,.55)', hidden:'#2f4a3f', hiddenText:'#ffd27a' },
    den:   { name:'Đen VIP',    bg:'#2a2520', line:'#c9a86a', river:'#d7b87a', piece:'#f3e7c9', pieceBorderR:'#e05a4f', pieceBorderB:'#e8d6b0', textR:'#d9483b', textB:'#1b1b1b', dot:'#c9a86a', sel:'rgba(240,181,74,.35)', last:'#ff6b5b', move:'rgba(46,204,113,.55)', cap:'rgba(255,107,91,.55)', hidden:'#5a3a2a', hiddenText:'#ffd27a' },
    trang: { name:'Trắng sáng', bg:'#f3efe6', line:'#6b6b6b', river:'#6b6b6b', piece:'#fffaf0', pieceBorderR:'#c0392b', pieceBorderB:'#222',    textR:'#c0392b', textB:'#111',    dot:'#777',    sel:'rgba(255,200,80,.45)',  last:'#e74c3c', move:'rgba(46,204,113,.55)', cap:'rgba(231,76,60,.55)', hidden:'#6b4a3a', hiddenText:'#ffd27a' },
    do:    { name:'Đỏ gỗ',      bg:'#e6c7a1', line:'#7a3f2a', river:'#7a3f2a', piece:'#f9ecd6', pieceBorderR:'#b83a2d', pieceBorderB:'#2b1b17', textR:'#b83a2d', textB:'#201614', dot:'#7a3f2a', sel:'rgba(255,220,120,.45)', last:'#d84335', move:'rgba(56,142,60,.55)', cap:'rgba(229,57,53,.55)', hidden:'#5a2f2a', hiddenText:'#ffd27a' }
  };

  let skin = localStorage.getItem(LS_SKIN) || 'go';
  if (!SKINS[skin]) skin = 'go';
  if (els.skin) { els.skin.value = skin; els.skin.addEventListener('change', () => { skin = els.skin.value; localStorage.setItem(LS_SKIN, skin); draw(); }); }

  let state = X.parseFen(X.START_FEN);
  let selected = -1, legal = [], history = [], thinking = false;
  let lastResult = null;
  let flipped = false; // false = red bottom

  function humanSide() { return (els.player && els.player.value === 'b') ? 'b' : 'r'; }
  function aiSide() { return X.enemy(humanSide()); }
  function darkMode() { return !!(cfg.demoUp && els.upMode && els.upMode.checked); }

  function newGame() {
    if (darkMode()) state = X.makeDarkState();
    else state = X.parseFen(X.START_FEN);
    selected = -1; legal = []; history = []; lastResult = null; thinking = false;
    if (els.moves) els.moves.innerHTML = '';
    if (els.hint) els.hint.innerHTML = darkMode()
      ? 'Cờ úp: quân (trừ Tướng) được úp ngẫu nhiên. Quân úp đi theo luật quân của <b>vị trí gốc</b> của nó; khi đi sẽ lật mở. Ăn quân là lật quân đó.'
      : (cfg.demoMode === 'server' ? 'Server tính nước trên điện thoại/Windows; trình duyệt chỉ gửi trạng thái ván.' : 'Engine chạy ngay trong trình duyệt. Có thể đổi skin bàn cờ, lật bàn, và chọn mức độ.');
    draw(); updateInfo();
    if (els.mode && els.mode.value === 'server') serverHealth();
    if (state.turn === aiSide()) setTimeout(aiTurn, 250);
  }

  function setKV(list) { if (els.kv) els.kv.innerHTML = list.map(([k,v]) => `<div class="kv"><span>${k}</span><strong>${v}</strong></div>`).join(''); }
  function setStatus(text, cls) { if (els.status) els.status.innerHTML = `<span class="dot ${cls||''}"></span>${text}`; }

  function addMoveLog(uci, note) {
    if (!els.moves) return;
    const span = document.createElement('div');
    const n = history.length;
    span.textContent = (n % 2 ? '' : Math.ceil(n/2) + '. ') + uci + (note ? '  ' + note : '');
    els.moves.appendChild(span);
    els.moves.scrollTop = els.moves.scrollHeight;
  }

  function displayRow(r) { return flipped ? (9 - r) : r; }
  function displayCol(c) { return flipped ? (8 - c) : c; }
  function boardRow(dr) { return flipped ? (9 - dr) : dr; }
  function boardCol(dc) { return flipped ? (8 - dc) : dc; }

  function draw() {
    const W = canvas.clientWidth || 360, H = Math.round(W * 10 / 9);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const sk = SKINS[skin] || SKINS.go;
    const m = Math.max(24, W * 0.065), dx = (W - 2*m)/8, dy = (H - 2*m)/9;
    const xy = (r,c) => ({ x: m + displayCol(c)*dx, y: m + displayRow(r)*dy });
    const xyi = i => xy(X.rowOf(i), X.colOf(i));

    // nền
    ctx.fillStyle = sk.bg; ctx.fillRect(0,0,W,H);
    // vân gỗ nhẹ
    if (skin === 'go' || skin === 'do') {
      ctx.save(); ctx.globalAlpha = 0.06; ctx.strokeStyle = '#000';
      for (let y=0;y<H;y+=6){ ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y+ (y%12?1:-1)); ctx.stroke(); }
      ctx.restore();
    }
    ctx.strokeStyle = sk.line; ctx.lineWidth = 1.2;
    for (let r=0;r<10;r++){ const p1=xy(r,0), p2=xy(r,8); ctx.beginPath(); ctx.moveTo(p1.x,p1.y); ctx.lineTo(p2.x,p2.y); ctx.stroke(); }
    for (let c=0;c<9;c++){
      const t0=xy(0,c), t4=xy(4,c), b5=xy(5,c), b9=xy(9,c);
      ctx.beginPath(); ctx.moveTo(t0.x,t0.y); ctx.lineTo(t4.x,t4.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b5.x,b5.y); ctx.lineTo(b9.x,b9.y); ctx.stroke();
    }
    // outer border
    ctx.strokeStyle = sk.line; ctx.lineWidth = 2;
    const tl=xy(0,0), br=xy(9,8);
    ctx.strokeRect(Math.min(tl.x,br.x)-3, Math.min(tl.y,br.y)-3, Math.abs(br.x-tl.x)+6, Math.abs(br.y-tl.y)+6);

    // palace
    function palace(r1,r2){
      const a=xy(r1,3), b=xy(r2,5), c=xy(r1,5), d=xy(r2,3);
      ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c.x,c.y); ctx.lineTo(d.x,d.y); ctx.stroke();
    }
    ctx.lineWidth = 1.2;
    palace(0,2); palace(7,9);

    // river
    ctx.save(); ctx.fillStyle = sk.river; ctx.font = `bold ${Math.max(13, W*0.045)}px serif`;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    const riverY = (xy(4,4).y + xy(5,4).y)/2;
    const left = flipped ? '漢 界          楚 河' : '楚 河          漢 界';
    ctx.fillText(left, W/2, riverY);
    ctx.restore();

    // markers
    ctx.strokeStyle = sk.dot; ctx.lineWidth = 1;
    const marks = [[2,1],[2,7],[3,0],[3,2],[3,4],[3,6],[3,8],[7,1],[7,7],[6,0],[6,2],[6,4],[6,6],[6,8]];
    for (const [r,c] of marks) {
      const p=xy(r,c); const g=Math.max(3, dx*0.08), L=Math.max(6, dx*0.18);
      [[-1,-1],[-1,1],[1,-1],[1,1]].forEach(([sx,sy])=>{
        if ((c===0 && sx===-1) || (c===8 && sx===1)) return;
        ctx.beginPath(); ctx.moveTo(p.x+sx*g, p.y+sy*(g+L)); ctx.lineTo(p.x+sx*g,p.y+sy*g); ctx.lineTo(p.x+sx*(g+L),p.y+sy*g); ctx.stroke();
      });
    }

    // last move highlight
    if (state.lastMove) {
      [state.lastMove.from, state.lastMove.to].forEach(i=>{
        const p=xyi(i); ctx.strokeStyle=sk.last; ctx.lineWidth=2.5;
        ctx.beginPath(); ctx.arc(p.x,p.y, Math.min(dx,dy)*0.48,0,Math.PI*2); ctx.stroke();
      });
    }

    // selection & legal
    if (selected >= 0) {
      const p=xyi(selected);
      ctx.fillStyle=sk.sel; ctx.beginPath(); ctx.arc(p.x,p.y, Math.min(dx,dy)*0.48,0,Math.PI*2); ctx.fill();
      legal.forEach(mv=>{
        const q=xyi(mv.to);
        ctx.fillStyle = mv.captured ? sk.cap : sk.move;
        ctx.beginPath(); ctx.arc(q.x,q.y, Math.min(dx,dy)*(mv.captured?0.45:0.18),0,Math.PI*2); ctx.fill();
      });
    }

    // pieces
    const R = Math.min(dx,dy)*0.43;
    for (let i=0;i<90;i++){
      const p = state.board[i]; if(!p) continue;
      const q = xyi(i);
      const red = X.sideOf(p)==='r';
      const hidden = X.isDark(state) && X.isHiddenAt(state, i) && red !== (humanSide()==='r') ? true : (X.isDark(state) && X.isHiddenAt(state,i));
      // in cờ úp: show hidden for both sides as face-down? No - both sides' pieces are face down until revealed.
      const isHiddenPiece = X.isDark(state) && X.isHiddenAt(state, i);

      ctx.beginPath(); ctx.arc(q.x,q.y,R,0,Math.PI*2);
      ctx.fillStyle = isHiddenPiece ? sk.hidden : sk.piece;
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = isHiddenPiece ? sk.hiddenText : (red ? sk.pieceBorderR : sk.pieceBorderB);
      ctx.stroke();
      if (!isHiddenPiece) {
        ctx.beginPath(); ctx.arc(q.x,q.y,R*0.82,0,Math.PI*2);
        ctx.lineWidth=1; ctx.strokeStyle = red ? sk.pieceBorderR : sk.pieceBorderB; ctx.stroke();
      }
      ctx.fillStyle = isHiddenPiece ? sk.hiddenText : (red ? sk.textR : sk.textB);
      ctx.font = `bold ${R*1.05}px "Noto Serif","Times New Roman",serif`;
      ctx.textAlign='center'; ctx.textBaseline='middle';
      if (isHiddenPiece) {
        // show origin hint as small text? no - keep it hidden. Show '?' or the origin mark subtly.
        // Better UX: show a small dot indicating it's hidden, no letter
        ctx.fillText('暗', q.x, q.y+1);
      } else {
        ctx.fillText(X.PIECE_CN[p], q.x, q.y+1);
      }
    }

    // coordinates
    ctx.save(); ctx.fillStyle = sk.line; ctx.globalAlpha=0.55; ctx.font = `${Math.max(9, W*0.024)}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
    for(let c=0;c<9;c++){ const dc=displayCol(c); const p=xy(9,c); ctx.fillText(String.fromCharCode(97+dc), p.x, p.y + m*0.55); }
    for(let r=0;r<10;r++){ const dr=displayRow(r); const p=xy(r,0); ctx.fillText(String(10-dr), p.x - m*0.55, p.y); }
    ctx.restore();
  }

  function pieceName(p) { return X.PIECE_VN[p] || X.PIECE_CN[p] || p; }

  function updateInfo() {
    const turnName = state.turn === 'r' ? 'Đỏ' : 'Đen';
    const inCheck = X.inCheck(state, state.turn);
    const mate = X.isCheckmate(state);
    const stale = X.isStalemate(state);
    if (mate) {
      const winner = state.turn === 'r' ? 'Đen' : 'Đỏ';
      setStatus(`Chiếu hết! ${winner} thắng.`, 'on');
    } else if (stale) {
      setStatus(`Hết nước đi! ${state.turn === 'r' ? 'Đen' : 'Đỏ'} thắng (hết nước).`, 'on');
    } else {
      setStatus(`Lượt ${turnName}${thinking ? ' · AI đang tính…' : (state.turn===humanSide()?' · Bạn đi':' · Máy đi')}${inCheck ? ' · CHIẾU TƯỚNG!' : ''}`, thinking ? '' : 'on');
    }
    const last = lastResult || {};
    setKV([
      ['Chế độ', darkMode() ? 'Cờ Úp' : 'Cờ Tướng'],
      ['Lượt', turnName],
      ['Luật', inCheck ? 'ĐANG CHIẾU' : 'Hợp lệ'],
      ['Nền tính', (els.mode && els.mode.value==='server' && !darkMode()) ? 'Server' : 'Trình duyệt'],
      ['Điểm', last.score !== undefined ? (last.score>0?'+':'')+last.score : '—'],
      ['Độ sâu / nút', last.depth !== undefined ? `${last.depth} / ${(last.nodes||0).toLocaleString('vi-VN')}` : '—'],
      ['Nước AI', last.move || '—']
    ]);
  }

  function doMove(m, note) {
    const uci = X.moveToUcci(m);
    const side = state.turn;
    const cap = m.captured;
    const wasHidden = X.isDark(state) && X.isHiddenAt(state, m.from);
    const movingPiece = state.board[m.from];
    state = X.applyMove(state, m);
    history.push(uci);
    selected = -1; legal = [];
    let n = '';
    if (wasHidden) n = `[lật ${pieceName(movingPiece)}]`;
    if (cap) n += (n?' ':'') + `ăn ${pieceName(cap)}`;
    if (note) n += (n?' ':'') + note;
    addMoveLog(uci, n);
    draw(); updateInfo();

    const mate = X.isCheckmate(state);
    const stale = X.isStalemate(state);
    if (mate || stale) {
      const winner = state.turn === 'r' ? 'Đen' : 'Đỏ';
      const reason = mate ? 'chiếu hết' : 'hết nước đi';
      if (els.hint) els.hint.innerHTML = `<b style="color:#d4a017">${winner} thắng!</b> (${reason}). Bấm <b>Ván mới</b> để chơi lại.`;
      return;
    }
    if (state.turn === aiSide()) setTimeout(aiTurn, 180);
  }

  async function serverHealth(silent) {
    if (!els.serverUrl) return false;
    const url = els.serverUrl.value.trim().replace(/\/+$/, '');
    if (!url) return false;
    try {
      const r = await fetch(url + '/health', { signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (els.hint) els.hint.innerHTML = `Server kết nối <b style="color:#2ecc71">OK</b> · ${j.engine || 'Engine'}${j.book ? ' · có book' : ''}`;
      return true;
    } catch (e) {
      if (!silent && els.hint) els.hint.innerHTML = `Chưa kết nối được server (<code>${url}</code>). Hãy chạy server trên Termux/PC hoặc bấm <b>Chạy bằng trình duyệt</b>.`;
      return false;
    }
  }

  async function aiTurn() {
    if (thinking) return;
    thinking = true; updateInfo();
    const level = +(els.level ? els.level.value : 2);
    try {
      let res;
      const useServer = els.mode && els.mode.value === 'server' && !darkMode();
      if (useServer) {
        const url = els.serverUrl.value.trim().replace(/\/+$/, '');
        const r = await fetch(url + '/bestmove', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ fen: X.toFen(state), level, mode: darkMode() ? 'up' : 'std' }),
          signal: AbortSignal.timeout(15000)
        });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        res = await r.json();
        if (!res.move) throw new Error('Server không trả nước đi');
      } else {
        // Use state object so dark mode works
        res = await new Promise(resolve => {
          // run async-ish to keep UI responsive
          setTimeout(() => {
            try { resolve(E.bestMove(state, level, { dark: darkMode() })); }
            catch(err) { resolve({ error: err.message }); }
          }, 30);
        });
        if (res && res.error) throw new Error(res.error);
      }
      lastResult = res;
      const m = X.ucciToMove(res.move);
      if (!m) throw new Error('Nước đi không hợp lệ: ' + (res.move||''));
      const legalList = X.legalMoves(state);
      const found = legalList.find(x => x.from===m.from && x.to===m.to);
      if (!found) {
        // fallback: pick first legal
        console.warn('AI move not legal, fallback', res.move);
        const fb = legalList[0];
        if (!fb) throw new Error('Không còn nước đi');
        thinking = false;
        doMove(fb, '[fallback]');
        return;
      }
      thinking = false;
      doMove(found, res.book ? '[book]' : (res.source ? '' : ''));
    } catch (e) {
      thinking = false;
      setStatus('Lỗi: ' + e.message, 'err');
      if (els.hint) els.hint.innerHTML = `Không lấy được nước từ server. Bấm <b>Chạy bằng trình duyệt</b> để thử ngay. (${e.message})`;
      updateInfo();
    }
  }

  // Input
  canvas.addEventListener('click', ev => {
    if (thinking) return;
    if (state.turn !== humanSide()) return;
    if (X.isCheckmate(state) || X.isStalemate(state)) return;
    const rect = canvas.getBoundingClientRect();
    const W = rect.width, H = rect.height;
    const m = Math.max(24, W * 0.065), dx = (W-2*m)/8, dy = (H-2*m)/9;
    const px = (ev.clientX - rect.left) * (canvas.clientWidth / rect.width);
    const py = (ev.clientY - rect.top)  * (canvas.clientHeight / rect.height);
    // find nearest displayed square
    let best = -1, bd = 1e9;
    for (let i=0;i<90;i++){
      const r=X.rowOf(i), c=X.colOf(i);
      const dr = flipped ? (9-r) : r;
      const dc = flipped ? (8-c) : c;
      const x = m + dc*dx, y = m + dr*dy;
      const d = Math.hypot(px-x, py-y);
      if (d < bd) { bd=d; best=i; }
    }
    if (bd > Math.min(dx,dy)*0.55) return;

    const p = state.board[best];
    if (selected >= 0) {
      const mv = legal.find(x => x.to === best);
      if (mv) { doMove(mv); return; }
    }
    if (p && X.sideOf(p) === humanSide()) {
      selected = best;
      legal = X.legalMoves(state).filter(x => x.from === best);
      if (legal.length === 0 && els.hint) {
        const hidden = X.isDark(state) && X.isHiddenAt(state, best);
        els.hint.innerHTML = hidden
          ? 'Quân úp này hiện không có nước đi hợp lệ (bị chặn hoặc sẽ lộ tướng).'
          : 'Quân này không có nước đi hợp lệ.';
      }
    } else {
      selected = -1; legal = [];
    }
    draw();
  });

  function undo() {
    if (history.length === 0 || thinking) return;
    // undo until it's human's turn again (undo 2 plies usually)
    const target = Math.max(0, history.length - (history.length % 2 === 0 ? 2 : 1));
    rebuildTo(target);
  }

  function rebuildTo(count) {
    const base = darkMode() ? X.makeDarkState() : X.parseFen(X.START_FEN);
    // We can't reconstruct random dark state. So for dark mode, just restart.
    if (darkMode()) {
      // For cờ úp we keep a snapshot history
      if (count === 0) { newGame(); return; }
      // rebuild from snapshots
      if (snapshots.length > count) {
        state = cloneState(snapshots[count]);
        history = history.slice(0, count);
        moveLog = moveLog.slice(0, count);
        selected=-1; legal=[]; lastResult=null;
        if (els.moves) { els.moves.innerHTML=''; moveLog.forEach(t=>{ const span=document.createElement('div'); span.textContent=t; els.moves.appendChild(span); }); }
        draw(); updateInfo();
        return;
      }
      newGame(); return;
    }
    let s = X.parseFen(X.START_FEN);
    const newHist = history.slice(0, count);
    if (els.moves) els.moves.innerHTML='';
    const oldMoves = history.slice();
    history = [];
    // replay
    // but we lost move objects; rebuild by UCCI
    // easier: keep snapshots
    state = X.parseFen(X.START_FEN);
    selected=-1; legal=[]; lastResult=null;
    // replay using stored snapshots
    if (snapshots.length > count) {
      state = cloneState(snapshots[count]);
      history = oldMoves.slice(0,count);
      moveLog = moveLog.slice(0,count);
      if (els.moves) { els.moves.innerHTML=''; moveLog.forEach(t=>{ const span=document.createElement('div'); span.textContent=t; els.moves.appendChild(span); }); }
    } else {
      // rebuild from start
      state = X.parseFen(X.START_FEN);
      history = [];
      moveLog = [];
      for (let i=0;i<count;i++) {
        const u = oldMoves[i]; const mm = X.ucciToMove(u);
        const leg = X.legalMoves(state);
        const f = leg.find(x=>x.from===mm.from&&x.to===mm.to);
        if (!f) break;
        const wasHidden = X.isDark(state) && X.isHiddenAt(state,f.from);
        const movingPiece = state.board[f.from];
        const cap=f.captured;
        state = X.applyMove(state,f);
        history.push(u);
        let n=''; if (wasHidden) n=`[lật ${pieceName(movingPiece)}]`; if (cap) n+=(n?' ':'')+`ăn ${pieceName(cap)}`;
        const nn = (history.length%2? Math.ceil(history.length/2)+'. ':'') + u + (n?'  '+n:'');
        moveLog.push(nn);
        if (els.moves){ const span=document.createElement('div'); span.textContent=nn; els.moves.appendChild(span); }
      }
    }
    draw(); updateInfo();
  }

  function cloneState(s){
    return { board:s.board.slice(), turn:s.turn, halfmove:s.halfmove, fullmove:s.fullmove,
      lastMove: s.lastMove?{from:s.lastMove.from,to:s.lastMove.to}:null,
      dark:!!s.dark, hidden: s.hidden?s.hidden.slice():null, origin: s.origin?s.origin.slice():null };
  }

  let snapshots = [];
  let moveLog = [];
  // wrap doMove to save snapshots
  const _doMoveOrig = doMove;
  doMove = function(m, note) {
    snapshots.push(cloneState(state));
    // build log entry manually in patched way
    const uci = X.moveToUcci(m);
    const side = state.turn;
    const cap = m.captured;
    const wasHidden = X.isDark(state) && X.isHiddenAt(state, m.from);
    const movingPiece = state.board[m.from];
    state = X.applyMove(state, m);
    history.push(uci);
    selected = -1; legal = [];
    let n = '';
    if (wasHidden) n = `[lật ${pieceName(movingPiece)}]`;
    if (cap) n += (n?' ':'') + `ăn ${pieceName(cap)}`;
    if (note) n += (n?' ':'') + note;
    const logEntry = (history.length % 2 ? Math.ceil(history.length/2)+'. ' : '') + uci + (n ? '  ' + n : '');
    // but our addMoveLog formatted differently; just keep simple
    moveLog.push((history.length % 2 ? Math.ceil(history.length/2)+'. ' : '') + uci + (n ? '  ' + n : ''));
    if (els.moves) {
      const span = document.createElement('div');
      span.textContent = (history.length % 2 ? Math.ceil(history.length/2)+'. ' : '') + uci + (n ? '  ' + n : '');
      els.moves.appendChild(span);
      els.moves.scrollTop = els.moves.scrollHeight;
    }
    draw(); updateInfo();

    const mate = X.isCheckmate(state);
    const stale = X.isStalemate(state);
    if (mate || stale) {
      const winner = state.turn === 'r' ? 'Đen' : 'Đỏ';
      const reason = mate ? 'chiếu hết' : 'hết nước đi';
      if (els.hint) els.hint.innerHTML = `<b style="color:#d4a017">${winner} thắng!</b> (${reason}). Bấm <b>Ván mới</b> để chơi lại.`;
      return;
    }
    if (state.turn === aiSide()) setTimeout(aiTurn, 180);
  };

  function doNewGame() { snapshots=[]; moveLog=[]; newGame(); }

  // Buttons
  if (els.btnNew) els.btnNew.addEventListener('click', doNewGame);
  if (els.btnUndo) els.btnUndo.addEventListener('click', undo);
  if (els.btnHint) els.btnHint.addEventListener('click', async () => {
    if (thinking || X.isCheckmate(state) || X.isStalemate(state)) return;
    thinking = true; setStatus('Đang tính gợi ý…','');
    try {
      const res = await new Promise(resolve => setTimeout(()=>{
        try { resolve(E.bestMove(state, Math.max(3, +(els.level?els.level.value:2)), {dark:darkMode()})); }
        catch(e){ resolve({error:e.message}); }
      }, 30));
      if (res.error) throw new Error(res.error);
      lastResult = res;
      const mv = X.ucciToMove(res.move);
      if (mv) {
        selected = mv.from; legal = X.legalMoves(state).filter(m=>m.from===mv.from);
        const fromName = X.squareName(mv.from), toName = X.squareName(mv.to);
        if (els.hint) els.hint.innerHTML = `Gợi ý: <b>${fromName} → ${toName}</b> (${res.move}) · điểm ${res.score} · sâu ${res.depth} · ${ (res.nodes||0).toLocaleString('vi-VN')} nút · ${res.source||''}`;
        draw();
      }
    } catch(e) { if (els.hint) els.hint.innerHTML = 'Không lấy được gợi ý: ' + e.message; }
    thinking = false; updateInfo();
  });
  if (els.btnRefresh) els.btnRefresh.addEventListener('click', () => { if(els.serverUrl) localStorage.setItem(LS_URL, els.serverUrl.value.trim()); serverHealth(); });
  if (els.btnFallback) els.btnFallback.addEventListener('click', () => { if(els.mode) els.mode.value='browser'; updateInfo(); if(els.hint) els.hint.innerHTML='Đã chuyển sang engine trình duyệt.'; });
  if (els.btnCheck) els.btnCheck.addEventListener('click', () => {
    const chk = X.inCheck(state, state.turn);
    const legalN = X.legalMoves(state).length;
    setStatus(chk ? `ĐANG CHIẾU ${state.turn==='r'?'Đỏ':'Đen'}! (${legalN} nước hợp lệ)` : `Không bị chiếu. (${legalN} nước hợp lệ)`, chk?'err':'on');
  });
  if (els.btnFlip) els.btnFlip.addEventListener('click', () => { flipped=!flipped; draw(); });
  if (els.btnRules) els.btnRules.addEventListener('click', () => {
    const box = document.getElementById('rulesBox');
    if (box) { box.style.display = box.style.display==='none'?'block':'none'; }
    else alert('Luật cờ tướng: Tướng đi ngang/dọc 1 ô trong cung; Sĩ chéo 1 ô trong cung; Tượng chéo 2 ô không qua sông, không bị chặn mắt; Mã đi chữ L, không bị chặn chân; Xe đi ngang/dọc không giới hạn; Pháo đi như Xe nhưng ăn phải nhảy qua đúng 1 quân; Tốt đi thẳng 1 ô, qua sông được đi ngang. Tướng không được đối mặt trực tiếp. Cờ úp: quân (trừ Tướng) úp ngẫu nhiên, quân úp đi theo luật quân ở vị trí xuất phát của nó, khi đi sẽ lật mở.');
  });

  [els.mode, els.player, els.upMode].forEach(el => el && el.addEventListener('change', () => { doNewGame(); }));
  if (els.level) els.level.addEventListener('change', () => updateInfo());

  window.addEventListener('resize', draw);
  doNewGame();
})();
