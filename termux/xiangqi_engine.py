"""Luật cờ tướng + engine tối giản chạy trên Termux (chỉ dùng thư viện chuẩn Python)."""
import random

START_FEN = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1"
FILES = "abcdefghi"
VAL = {"K": 10000, "R": 900, "C": 450, "N": 400, "B": 200, "A": 200, "P": 100}
PIECE_CN = {
    "K": "帥", "A": "仕", "B": "相", "N": "傌", "R": "俥", "C": "炮", "P": "兵",
    "k": "將", "a": "士", "b": "象", "n": "馬", "r": "車", "c": "砲", "p": "卒",
}

idx = lambda r, c: r * 9 + c
row_of = lambda i: i // 9
col_of = lambda i: i % 9
side_of = lambda p: "r" if p.isupper() else "b"
enemy = lambda s: "b" if s == "r" else "r"
in_board = lambda r, c: 0 <= r < 10 and 0 <= c < 9
in_palace = lambda r, c, s: 3 <= c <= 5 and (7 <= r <= 9 if s == "r" else 0 <= r <= 2)
own_half = lambda r, s: (r >= 5 if s == "r" else r <= 4)
crossed = lambda r, s: (r <= 4 if s == "r" else r >= 5)


def parse_fen(fen):
    parts = (fen or START_FEN).strip().split()
    board = [""] * 90
    for r, line in enumerate(parts[0].split("/")):
        c = 0
        for ch in line:
            if ch.isdigit():
                c += int(ch)
            elif ch != ".":
                board[idx(r, c)] = ch
                c += 1
    turn = parts[1] if len(parts) > 1 else "w"
    turn = {"w": "r", "b": "b"}.get(turn, "r")
    return {"board": board, "turn": turn, "halfmove": int(parts[4]) if len(parts) > 4 else 0,
            "fullmove": int(parts[5]) if len(parts) > 5 else 1}


def to_fen(state):
    rows = []
    for r in range(10):
        s, empty = "", 0
        for c in range(9):
            p = state["board"][idx(r, c)]
            if not p:
                empty += 1
            else:
                if empty:
                    s += str(empty)
                    empty = 0
                s += p
        if empty:
            s += str(empty)
        rows.append(s)
    turn = "b" if state["turn"] == "b" else "w"
    return "/".join(rows) + f" {turn} - - {state['halfmove']} {state['fullmove']}"


def square_name(i):
    return FILES[col_of(i)] + str(9 - row_of(i))


def name_to_square(name):
    if not name or len(name) < 2:
        return -1
    c = FILES.find(name[0].lower())
    try:
        r = 9 - int(name[1])
    except ValueError:
        return -1
    return idx(r, c) if c >= 0 and 0 <= r < 10 else -1


def move_to_ucci(m):
    return square_name(m["from"]) + square_name(m["to"])


def ucci_to_move(s):
    if not s or len(s) < 4:
        return None
    return {"from": name_to_square(s[:2]), "to": name_to_square(s[2:4])}


def find_king(board, s):
    k = "K" if s == "r" else "k"
    return board.index(k) if k in board else -1


def pseudo_moves(board, s):
    moves = []

    def add(fr, r, c):
        if not in_board(r, c):
            return
        to = idx(r, c)
        target = board[to]
        if target and side_of(target) == s:
            return
        moves.append({"from": fr, "to": to, "piece": board[fr], "captured": target or ""})

    for i, p in enumerate(board):
        if not p or side_of(p) != s:
            continue
        r, c, t = row_of(i), col_of(i), p.upper()
        if t == "K":
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if in_palace(r + dr, c + dc, s):
                    add(i, r + dr, c + dc)
            ek = find_king(board, enemy(s))
            if ek >= 0 and col_of(ek) == c:
                lo, hi = min(r, row_of(ek)) + 1, max(r, row_of(ek))
                if not any(board[idx(rr, c)] for rr in range(lo, hi)):
                    moves.append({"from": i, "to": ek, "piece": p, "captured": board[ek]})
        elif t == "A":
            for dr, dc in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
                if in_palace(r + dr, c + dc, s):
                    add(i, r + dr, c + dc)
        elif t == "B":
            for dr, dc in ((2, 2), (2, -2), (-2, 2), (-2, -2)):
                nr, nc = r + dr, c + dc
                if in_board(nr, nc) and own_half(nr, s) and not board[idx(r + dr // 2, c + dc // 2)]:
                    add(i, nr, nc)
        elif t == "N":
            horse = ((1, 2, 1, 0), (1, -2, 1, 0), (-1, 2, -1, 0), (-1, -2, -1, 0),
                     (2, 1, 0, 1), (2, -1, 0, -1), (-2, 1, 0, 1), (-2, -1, 0, -1))
            for dr, dc, lr, lc in horse:
                if in_board(r + lr, c + lc) and not board[idx(r + lr, c + lc)]:
                    add(i, r + dr, c + dc)
        elif t in ("R", "C"):
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nr, nc, screen = r + dr, c + dc, False
                while in_board(nr, nc):
                    to = idx(nr, nc)
                    target = board[to]
                    if not screen:
                        if not target:
                            moves.append({"from": i, "to": to, "piece": p, "captured": ""})
                        else:
                            if t == "R" and side_of(target) != s:
                                moves.append({"from": i, "to": to, "piece": p, "captured": target})
                            screen = True
                    elif target:
                        if t == "C" and side_of(target) != s:
                            moves.append({"from": i, "to": to, "piece": p, "captured": target})
                        break
                    nr += dr
                    nc += dc
        elif t == "P":
            fwd = -1 if s == "r" else 1
            add(i, r + fwd, c)
            if crossed(r, s):
                add(i, r, c - 1)
                add(i, r, c + 1)
    return moves


def apply_move(state, m):
    board = state["board"][:]
    piece = board[m["from"]]
    board[m["to"]] = piece
    board[m["from"]] = ""
    return {
        "board": board,
        "turn": enemy(state["turn"]),
        "halfmove": 0 if (m.get("captured") or piece.upper() == "P") else state["halfmove"] + 1,
        "fullmove": state["fullmove"] + (1 if state["turn"] == "b" else 0),
    }


def in_check(state, s):
    k = find_king(state["board"], s)
    return k < 0 or any(m["to"] == k for m in pseudo_moves(state["board"], enemy(s)))


def legal_moves(state):
    s = state["turn"]
    return [m for m in pseudo_moves(state["board"], s) if not in_check(apply_move(state, m), s)]


def evaluate(state):
    score = 0
    board = state["board"]
    for i, p in enumerate(board):
        if not p:
            continue
        r, c, s, t = row_of(i), col_of(i), side_of(p), p.upper()
        v = VAL.get(t, 0)
        if t == "P":
            adv = 9 - r if s == "r" else r
            v += adv * 12 + (60 if crossed(r, s) else 0) + (4 - abs(4 - c)) * 3
        elif t in ("N", "C"):
            adv = 9 - r if s == "r" else r
            v += (4 - abs(4 - c)) * 4 + adv * 2
        elif t == "R":
            v += (9 - r if s == "r" else r) * 3
        elif t in ("B", "A") and c == 4:
            v += 8
        score += v if s == "r" else -v
    return score if state["turn"] == "r" else -score


def build_book():
    lines = [
        ("h2e2", ["h9g7", "h7e7", "b7e7", "c9c7"]),
        ("b2e2", ["h9g7", "h7e7", "b7e7"]),
        ("e2e3", ["h9g7", "h7e7", "c9c7"]),
        ("g0e2", ["h9g7", "b7e7"]),
        ("h0g2", ["h9g7", "h7e7"]),
    ]
    def key(fen):
        return " ".join(fen.strip().split()[:2])
    book = {}
    st0 = parse_fen(START_FEN)
    book[key(START_FEN)] = [first for first, _ in lines]
    for first, replies in lines:
        st1 = apply_move(st0, ucci_to_move(first))
        book[key(to_fen(st1))] = list(replies)
    return book


BOOK = build_book()


def order_moves(state, moves, tt=None):
    def score(m):
        s = 0
        if tt and move_to_ucci(m) == tt:
            s += 100000
        if m["captured"]:
            s += 10000 + VAL.get(m["captured"].upper(), 0) * 10 - VAL.get(m["piece"].upper(), 0)
        return s
    return sorted(moves, key=score, reverse=True)


def search(state, depth, alpha, beta, ctx):
    ctx["nodes"] += 1
    if depth <= 0 or state["halfmove"] >= 100:
        return evaluate(state)
    moves = order_moves(state, legal_moves(state))
    if not moves:
        return -90000 + (10 - depth)
    best = -10 ** 9
    for m in moves:
        v = -search(apply_move(state, m), depth - 1, -beta, -alpha, ctx)
        if v > best:
            best = v
        if v > alpha:
            alpha = v
        if alpha >= beta:
            break
    return best


def best_move(fen, level=2, mode="normal"):
    """Trả về dict {move, score, depth, nodes, pv, source, book}."""
    lvl = max(1, min(4, int(level or 2)))
    state = parse_fen(fen)
    key = " ".join((fen or START_FEN).strip().split()[:2])
    legal = legal_moves(state)
    if lvl <= 3 and key in BOOK:
        picked = [mv for mv in BOOK[key]
                  if (lambda p: any(m["from"] == p["from"] and m["to"] == p["to"] for m in legal))(ucci_to_move(mv))]
        if picked:
            mv = random.choice(picked)
            return {"move": mv, "score": 0, "depth": 0, "nodes": 0, "pv": [mv],
                    "source": "Termux Engine · Kho khai cuộc", "book": True}
    depth = 3 if lvl >= 4 else (2 if lvl >= 2 else 1)
    ctx = {"nodes": 0}
    best, best_score = None, -10 ** 9
    for m in order_moves(state, legal):
        v = -search(apply_move(state, m), depth - 1, -10 ** 9, 10 ** 9, ctx)
        if v > best_score:
            best_score, best = v, m
    if not best:
        return {"move": "", "score": 0, "depth": depth, "nodes": ctx["nodes"],
                "pv": [], "source": "Termux Engine", "book": False}
    mv = move_to_ucci(best)
    return {"move": mv, "score": best_score, "depth": depth, "nodes": ctx["nodes"],
            "pv": [mv], "source": "Termux Engine (trên điện thoại)", "book": False}
