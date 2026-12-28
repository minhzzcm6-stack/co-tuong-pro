#!/usr/bin/env python3
"""Server cờ tướng chạy trên Termux / Windows: phục vụ website + API tính nước.

Tương thích với:
- Web demo trong cogiare-site (POST /bestmove {fen, level})
- Script kiểu zigaai.js (POST /bestmove {moves, fen, movetime, kind} -> {bestmove, score})

Ưu tiên engine Pikafish (UCI) nếu có binary trong thư mục này hoặc PATH.
Nếu không có, dùng engine Python tích hợp (chạy được ngay, không cần tải gì).
"""
import argparse
import json
import mimetypes
import os
import random
import shutil
import subprocess
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import xiangqi_engine as E

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.dirname(os.path.abspath(__file__))
LOCK = threading.Lock()

def find_uci_binary():
    # ưu tiên env / local / PATH
    env = os.environ.get('PIKAFISH_BIN') or os.environ.get('UCI_BIN')
    if env and os.path.isfile(env):
        return env
    names = []
    for n in os.listdir(HERE) if os.path.isdir(HERE) else []:
        nl = n.lower()
        if 'pikafish' in nl and os.path.isfile(os.path.join(HERE, n)) and os.access(os.path.join(HERE, n), os.X_OK):
            names.append(os.path.join(HERE, n))
    # ưu tiên armv8-dotprod > armv8 > bất kỳ
    def score(p):
        b = os.path.basename(p).lower()
        s = 0
        if 'android' in b: s += 10
        if 'armv8' in b or 'aarch64' in b: s += 5
        if 'dotprod' in b: s += 2
        if 'bmi2' in b: s -= 1
        return -s
    names.sort(key=score)
    if names:
        return names[0]
    for name in ('pikafish', 'pikafish-android', 'fairy-stockfish'):
        p = shutil.which(name)
        if p:
            return p
    return ''

UCI_BINARY = find_uci_binary()
UCI_PROC = None
UCI_LOCK = threading.Lock()
UCI_READY = False

def uci_init():
    global UCI_PROC, UCI_READY
    if not UCI_BINARY:
        return False
    if UCI_PROC and UCI_PROC.poll() is None and UCI_READY:
        return True
    try:
        if UCI_PROC and UCI_PROC.poll() is None:
            try: UCI_PROC.kill()
            except Exception: pass
        UCI_PROC = subprocess.Popen(
            [UCI_BINARY], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, text=True, bufsize=1
        )
        UCI_PROC.stdin.write('uci\n'); UCI_PROC.stdin.flush()
        _read_until('uciok', 10)
        # pikafish dùng UCI; bật các option an toàn nếu có
        UCI_PROC.stdin.write('setoption name Threads value 1\n')
        UCI_PROC.stdin.write('setoption name Hash value 64\n')
        UCI_PROC.stdin.write('isready\n'); UCI_PROC.stdin.flush()
        _read_until('readyok', 10)
        UCI_READY = True
        return True
    except Exception as e:
        print('[uci] init error:', e, flush=True)
        UCI_PROC = None
        UCI_READY = False
        return False

def _read_until(token, timeout=5):
    end = time.time() + timeout
    lines = []
    while time.time() < end:
        if not UCI_PROC or UCI_PROC.poll() is not None:
            break
        line = UCI_PROC.stdout.readline()
        if not line:
            time.sleep(0.01)
            continue
        line = line.strip()
        lines.append(line)
        if line.startswith(token):
            return lines
    return lines

def uci_bestmove(fen, moves=None, level=2, movetime=1500):
    global UCI_PROC, UCI_READY
    if not UCI_BINARY:
        return None
    with UCI_LOCK:
        if not uci_init():
            return None
        try:
            if moves:
                pos = 'position startpos moves ' + ' '.join(moves)
            else:
                pos = f'position fen {fen}'
            UCI_PROC.stdin.write(pos + '\n')
            go = f'go movetime {max(100, int(movetime))} depth {min(30, 4 + int(level) * 4)}'
            UCI_PROC.stdin.write(go + '\n')
            UCI_PROC.stdin.flush()
            lines = _read_until('bestmove', timeout=max(8, int(movetime) / 1000 + 6))
            best = ''
            info = {}
            for line in lines:
                if line.startswith('bestmove '):
                    parts = line.split()
                    best = parts[1] if len(parts) > 1 else ''
                elif line.startswith('info ') and ' score ' in line:
                    parts = line.split()
                    if 'cp' in parts:
                        try: info['score'] = int(parts[parts.index('cp') + 1])
                        except Exception: pass
                    elif 'mate' in parts:
                        try:
                            m = int(parts[parts.index('mate') + 1])
                            info['score'] = 100000 - abs(m) if m > 0 else -100000 + abs(m)
                        except Exception: pass
                    if 'depth' in parts:
                        try: info['depth'] = int(parts[parts.index('depth') + 1])
                        except Exception: pass
                    if 'nodes' in parts:
                        try: info['nodes'] = int(parts[parts.index('nodes') + 1])
                        except Exception: pass
                    if ' pv ' in line:
                        pv = line.split(' pv ', 1)[1].split()
                        info['pv'] = pv[:10]
            if best and best not in ('(none)', '0000'):
                info.update({'move': best, 'bestmove': best, 'source': f'Pikafish UCI ({os.path.basename(UCI_BINARY)})', 'book': False})
                return info
        except Exception as e:
            print('[uci] error:', e, flush=True)
            UCI_PROC = None
            UCI_READY = False
    return None


def fen_from_moves(moves):
    st = E.parse_fen(E.START_FEN)
    for mv in moves or []:
        m = E.ucci_to_move(mv)
        if not m: continue
        legal = E.legal_moves(st)
        found = None
        for lm in legal:
            if lm['from'] == m['from'] and lm['to'] == m['to']:
                found = lm
                break
        if found:
            st = E.apply_move(st, found)
    return E.to_fen(st)

def compute(body):
    fen = (body.get('fen') or E.START_FEN).strip()
    moves = body.get('moves') if isinstance(body.get('moves'), list) else None
    if moves:
        # nếu có moves thì tin moves, FEN chỉ để đối chiếu; vẫn tính fen từ moves cho chắc
        try:
            fen2 = fen_from_moves(moves)
            # nếu fen client gửi khớp thì dùng nó, không thì dùng fen2
            if not fen or len(fen.split('/')) != 10:
                fen = fen2
        except Exception:
            pass
    level = int(body.get('level') or 2)
    movetime = int(body.get('movetime') or (300 + level * 700))
    mode = body.get('mode', 'normal')
    use_uci = body.get('uci', True)

    if len(fen.split('/')) != 10:
        raise ValueError('FEN không hợp lệ (cần 10 hàng bàn cờ)')
    st = E.parse_fen(fen)
    E.legal_moves(st)

    # book
    key = ' '.join(fen.split()[:2])
    book = E.BOOK.get(key, [])
    if book and level <= 3 and not body.get('nobook'):
        legal = E.legal_moves(st)
        picks = []
        for mv in book:
            p = E.ucci_to_move(mv)
            if any(m['from'] == p['from'] and m['to'] == p['to'] for m in legal):
                picks.append(mv)
        if picks:
            mv = random.choice(picks)
            return {'ok': True, 'move': mv, 'bestmove': mv, 'score': 0, 'depth': 0, 'nodes': 0, 'pv': [mv],
                    'source': 'Server Termux · Kho khai cuộc', 'book': True, 'fen': fen}

    if use_uci and UCI_BINARY:
        r = uci_bestmove(fen, moves=moves, level=level, movetime=movetime)
        if r:
            r['fen'] = fen
            r['ok'] = True
            return r

    res = E.best_move(fen, level, mode)
    res['fen'] = fen
    res['bestmove'] = res.get('move', '')
    res['ok'] = True
    return res


class Handler(BaseHTTPRequestHandler):
    server_version = 'XiangqiTermux/1.1'

    def log_message(self, fmt, *args):
        print('[%s] ' % time.strftime('%H:%M:%S') + (fmt % args), flush=True)

    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Ziga-Token, X-Ziga-Key, X-Ziga-Device')

    def _json(self, data, code=200):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self._cors()
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _err(self, msg, code=400):
        self._json({'ok': False, 'error': str(msg)}, code)

    def _body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n > 500000:
            raise ValueError('Body quá lớn')
        raw = self.rfile.read(n).decode('utf-8') if n else ''
        if not raw:
            return {}
        try:
            return json.loads(raw)
        except Exception:
            # hỗ trợ form/query đơn giản
            qs = urllib.parse.parse_qs(raw)
            return {k: v[0] if len(v)==1 else v for k, v in qs.items()}

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(parsed.path)
        qs = urllib.parse.parse_qs(parsed.query)
        if path == '/health':
            return self._json({
                'ok': True, 'engine': f'Pikafish UCI ({os.path.basename(UCI_BINARY)})' if UCI_BINARY else 'Termux Python Engine',
                'book': True, 'uci_binary': os.path.basename(UCI_BINARY) if UCI_BINARY else '',
                'uci_path': UCI_BINARY or '',
                'time': time.strftime('%Y-%m-%d %H:%M:%S')
            })
        if path == '/book':
            fen = (qs.get('fen') or [E.START_FEN])[0]
            return self._json({'ok': True, 'fen': fen, 'moves': E.BOOK.get(' '.join(fen.strip().split()[:2]), [])})
        if path == '/bestmove':
            # hỗ trợ GET nhanh để test
            fen = (qs.get('fen') or [E.START_FEN])[0]
            level = int((qs.get('level') or ['2'])[0])
            try:
                with LOCK:
                    res = compute({'fen': fen, 'level': level})
                return self._json(res)
            except Exception as ex:
                return self._err(ex, 400)
        if path.startswith('/api/'):
            return self._err('Không tìm thấy endpoint', 404)
        # static
        rel = path.lstrip('/') or 'index.html'
        target = os.path.abspath(os.path.join(ROOT, rel))
        if not target.startswith(ROOT + os.sep) or not os.path.isfile(target):
            # SPA-ish fallback: thử .html
            t2 = target + '.html'
            if t2.startswith(ROOT + os.sep) and os.path.isfile(t2):
                target = t2
            else:
                return self._err('Không tìm thấy trang', 404)
        ctype = mimetypes.guess_type(target)[0] or 'application/octet-stream'
        if ctype.startswith('text/') or ctype in ('application/javascript', 'image/svg+xml', 'application/json'):
            ctype += '; charset=utf-8'
        data = open(target, 'rb').read()
        self.send_response(200)
        self._cors()
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        if path not in ('/bestmove', '/analyze', '/api/bestmove'):
            return self._err('Không tìm thấy endpoint', 404)
        try:
            body = self._body()
            with LOCK:
                res = compute(body)
            if path == '/analyze':
                fen = res.get('fen') or body.get('fen', E.START_FEN)
                res['evaluation'] = E.evaluate(E.parse_fen(fen))
            self._json(res)
        except Exception as ex:
            self._err(ex, 400)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=int(os.environ.get('PORT', '8080')))
    ap.add_argument('--host', default=os.environ.get('HOST', '0.0.0.0'))
    ap.add_argument('--uci', default=os.environ.get('PIKAFISH_BIN', ''))
    args = ap.parse_args()
    global UCI_BINARY
    if args.uci:
        UCI_BINARY = args.uci
    print(f'Server cờ tướng chạy tại http://0.0.0.0:{args.port}', flush=True)
    if UCI_BINARY:
        print(f'Engine UCI: {UCI_BINARY}', flush=True)
    else:
        print('Chưa thấy Pikafish binary. Dùng engine Python tích hợp (vẫn chạy được).', flush=True)
        print('Muốn dùng Pikafish: đặt binary vào thư mục termux/ hoặc chạy ./setup-pikafish-termux.sh', flush=True)
    ThreadingHTTPServer((args.host, args.port), Handler).serve_forever()


if __name__ == '__main__':
    main()
