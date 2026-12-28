#!/usr/bin/env python3
"""Sinh trang tĩnh cho website phần mềm cờ tướng từ data/products.json."""
import json
import os
import html

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = json.load(open(os.path.join(ROOT, 'data', 'products.json'), encoding='utf-8'))
SITE = DATA['site']
PRODUCTS = DATA['products']
HOTLINE = SITE['hotline']
ZALO = SITE['zalo']
TEL = SITE['tel']
AVATAR = SITE.get('avatar', 'assets/avatar.svg')
ZALO_RAW = SITE.get('zalo_raw', HOTLINE.replace('.', ''))


def e(s):
    return html.escape(str(s), quote=True)


def zalo_link(text='MUA NGAY', cls='btn btn-zalo'):
    return f'<a class="{cls}" href="{ZALO}" target="_blank" rel="noopener">💬 {text} · Zalo</a>'


def call_link(text='GỌI NGAY', cls='btn btn-gold'):
    return f'<a class="{cls}" href="{TEL}">📞 {text} {HOTLINE}</a>'


def header(prefix='', active=''):
    nav = [
        ('', 'Trang chủ', 'index.html'),
        ('sanpham', 'Sản phẩm', 'index.html#san-pham'),
        ('thu', 'Trang thử', 'index.html#trang-thu'),
        ('lienhe', 'Liên hệ', 'index.html#lien-he'),
    ]
    links = ''.join(
        f'<a href="{prefix}{href}"{" class=\"act\"" if k == active else ""}>{label}</a>'
        for k, label, href in nav
    )
    return f'''<header class="topbar"><div class="wrap topbar-in">
  <a class="brand" href="{prefix}index.html"><img src="{prefix}{AVATAR}" alt="Avatar" class="brand-avatar">
    <span>{e(SITE['name'])}<small>CỜ TƯỚNG · CỜ ÚP · ENGINE · AUTO</small></span></a>
  <nav class="nav">{links}</nav>
  <a class="hotline-top" href="{ZALO}" target="_blank" rel="noopener">Zalo {HOTLINE}</a>
</div></header>'''


def footer(prefix=''):
    return f'''<footer><div class="wrap footer-in">
  <div class="footer-brand">
    <img src="{prefix}{AVATAR}" alt="Avatar" class="footer-avatar">
    <div>
      <h4>{e(SITE['name'])}</h4>
      <p>{e(SITE['tagline'])}</p>
      <p>Liên hệ / chăm sóc khách hàng: <b>Zalo {HOTLINE}</b> · <a href="{ZALO}" target="_blank" rel="noopener" style="color:var(--gold2)">zalo.me/{ZALO_RAW}</a></p>
    </div>
  </div>
  <p class="footer-note">Ảnh minh họa & mô tả được biên tập từ nguồn công khai (Pikafish, Xiangqi.com, Wikipedia, cộng đồng cờ tướng). Sản phẩm là gói phần mềm/dịch vụ hỗ trợ cờ tướng & cờ úp.</p>
</div></footer>
<div class="sticky-contact">{zalo_link('NHẮN ZALO ' + HOTLINE)}{call_link('GỌI')}</div>'''


def page(title, body, depth=0, desc='', active=''):
    prefix = '../' * depth
    return f'''<!doctype html>
<html lang="vi"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc or SITE['tagline'])}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc or SITE['tagline'])}">
<meta property="og:image" content="{prefix}{AVATAR}">
<link rel="icon" href="{prefix}{AVATAR}">
<link rel="stylesheet" href="{prefix}css/style.css">
</head><body>
{header(prefix, active)}
{body}
{footer(prefix)}
</body></html>'''


def card(p, prefix):
    demo = f'{prefix}thu/{p["slug"]}.html'
    return f'''<article class="card">
  <div class="card-img"><a href="{prefix}san-pham/{p['slug']}.html"><img src="{prefix}{p['image']}" alt="{e(p['brand'])}" loading="lazy"></a>
    <span class="card-badge">{e(p['badge'])}</span></div>
  <div class="card-body">
    <div class="card-brand">{e(p['brand'])}</div>
    <h3 class="card-title"><a href="{prefix}san-pham/{p['slug']}.html">{e(p['name'])}</a></h3>
    <p class="card-short">{e(p['short'])}</p>
    <div class="card-price">{e(p['price'])}</div>
    <div class="card-hotline">Liên hệ mua: <b>Zalo {HOTLINE}</b></div>
  </div>
  <div class="card-actions"><a class="btn btn-ghost btn-sm" href="{demo}">▶ Trải nghiệm</a>{zalo_link('MUA NGAY', 'btn btn-zalo btn-sm')}</div>
</article>'''


def index_page():
    cards = ''.join(card(p, '') for p in PRODUCTS)
    demos = ''.join(
        f'<div class="feat-item"><h4>{e(p["brand"])}</h4><p>'
        + ('Engine chạy trên <b>điện thoại Termux / Windows Server</b>, web chỉ gọi nước qua API. '
           if p['demo_mode'] == 'server' else
           'Trải nghiệm ngay trên trình duyệt (<b>không cần cài đặt</b>), có bàn cờ, luật đủ và gợi ý nước. ')
        + f'<a href="thu/{p["slug"]}.html" style="color:var(--gold2);font-weight:700">Mở trang thử →</a></p></div>'
        for p in PRODUCTS
    )
    sources = ''.join(
        f'<a class="src" href="{e(s["url"])}" target="_blank" rel="noopener">'
        f'<img src="{e(s["image"])}" alt="{e(s["name"])}" loading="lazy">'
        f'<div><h4>{e(s["name"])}</h4><p>{e(s["desc"])}</p></div></a>'
        for s in DATA['sources']
    )
    body = f'''<section class="hero"><div class="wrap hero-in">
 <div>
  <div class="hero-profile">
    <img src="{AVATAR}" alt="Ảnh đại diện" class="hero-avatar">
    <div>
      <div class="card-brand">CỜ TƯỚNG · CỜ ÚP · ENGINE · AUTO · BOOK</div>
      <div class="hero-contact-line">Liên hệ Zalo: <a href="{ZALO}" target="_blank" rel="noopener">{HOTLINE}</a></div>
    </div>
  </div>
  <h1>Phần mềm <em>Cờ Tướng / Cờ Úp</em><br>thử trước — mua sau</h1>
  <p>{e(SITE['tagline'])}. Mỗi sản phẩm có <b>ảnh</b>, <b>mô tả chức năng rõ ràng</b>, bảng giá và <b>trang trải nghiệm web</b> riêng. Hỗ trợ cài đặt, cấu hình và chạy server tận tình qua Zalo.</p>
  <div class="btnrow">{zalo_link('NHẮN ZALO MUA NGAY')}{call_link('GỌI')}<a class="btn btn-ghost" href="#trang-thu">▶ Trải nghiệm bản web</a></div>
  <div class="pills"><span class="pill">Có ảnh & mô tả rõ</span><span class="pill">Trang thử riêng từng phần mềm</span><span class="pill">Cờ ngửa & cờ úp</span><span class="pill">Hỗ trợ Zalo 1-1</span></div>
 </div>
 <div class="hero-img"><img src="assets/xiangqi-board.webp" alt="Bàn cờ tướng"></div>
</div></section>

<main class="wrap">
<section id="san-pham">
 <div class="sec-head"><div><h2>Danh sách phần mềm</h2><p>Chọn đúng nhu cầu: cờ ngửa, cờ úp, auto Android, engine PC hay server Termux/Windows. Bấm “Trải nghiệm” để thử trước.</p></div>
  <div style="color:var(--gold2);font-weight:700">{len(PRODUCTS)} sản phẩm</div></div>
 <div class="filter" id="filter">
   <button class="active" data-f="all">Tất cả</button>
   <button data-f="browser">Trải nghiệm web</button>
   <button data-f="server">Server / Termux</button>
   <button data-f="up">Cờ Úp</button>
   <button data-f="android">Điện thoại</button>
 </div>
 <div class="grid" id="cards">{cards}</div>
</section>

<section id="trang-thu">
 <div class="sec-head"><div><h2>Mỗi phần mềm đều có trang trải nghiệm</h2><p>Bản web thử ngay trong trình duyệt; bản Server/Termux gọi nước đi từ máy chủ của bạn (engine chạy trên điện thoại/PC, không chạy trên web).</p></div></div>
 <div class="feat">{demos}</div>
 <div class="cart-note" style="margin-top:16px">
  <b>Ghi chú:</b> Trang trải nghiệm web dùng để xem cách hoạt động (bàn cờ, luật, gợi ý nước). Bản mua chính thức được hỗ trợ cài đặt/cấu hình phù hợp máy và nhu cầu qua Zalo <b>{HOTLINE}</b>.
 </div>
</section>

<section id="lien-he" class="contact-section">
 <div class="sec-head"><div><h2>Liên hệ & chăm sóc khách hàng</h2><p>Tư vấn đúng nhu cầu, hỗ trợ cài đặt và kiểm tra chạy thực tế trước khi bàn giao.</p></div></div>
 <div class="contact-card">
   <img src="{AVATAR}" alt="Ảnh đại diện" class="contact-avatar">
   <div class="contact-body">
     <div class="card-brand">HỖ TRỢ TRỰC TIẾP</div>
     <h3 style="margin:6px 0 8px;font-size:24px">Zalo: <a href="{ZALO}" target="_blank" rel="noopener" style="color:var(--gold2)">{HOTLINE}</a></h3>
     <p style="color:var(--muted);margin:0 0 14px;line-height:1.7">Bán phần mềm cờ tướng, cờ úp, engine, book khai cuộc, tool hỗ trợ và dịch vụ cài đặt/server. Nhắn Zalo để được tư vấn gói phù hợp, xem demo và hướng dẫn sử dụng.</p>
     <div class="who">
       <div>✅ Có ảnh & mô tả rõ ràng từng sản phẩm</div>
       <div>✅ Có trang trải nghiệm bản web</div>
       <div>✅ Hỗ trợ cài đặt / cấu hình từ xa</div>
       <div>✅ Tư vấn chọn gói theo nhu cầu</div>
     </div>
     <div class="btnrow" style="margin-top:16px">{zalo_link('NHẮN ZALO ' + HOTLINE)}{call_link('GỌI')}</div>
   </div>
 </div>
</section>

<section id="nguon">
 <div class="sec-head"><div><h2>Nguồn ảnh & tài liệu tham khảo</h2><p>Ảnh minh họa và nội dung kỹ thuật được sưu tầm/biên tập từ cộng đồng cờ tướng và trang engine công khai.</p></div></div>
 <div class="src-grid">{sources}</div>
</section>
</main>
<script>
document.getElementById('filter').addEventListener('click', e => {{
  const b = e.target.closest('button'); if (!b) return;
  document.querySelectorAll('#filter button').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  const f = b.dataset.f;
  document.querySelectorAll('#cards .card').forEach(c => {{
    const p = DATA_MAP[c.dataset.slug];
    const show = f === 'all'
      || (f === 'browser' && p.demo_mode === 'browser')
      || (f === 'server' && p.demo_mode === 'server')
      || (f === 'up' && (p.demo_up || p.slug.includes('up') || p.slug.includes('book')))
      || (f === 'android' && (p.slug.includes('android') || p.slug.includes('up')));
    c.style.display = show ? '' : 'none';
  }});
}});
const DATA_MAP = {json.dumps({p['slug']: {'demo_mode': p['demo_mode'], 'demo_up': p['demo_up']} for p in PRODUCTS}, ensure_ascii=False)};
</script>'''
    # add data-slug to cards
    body = body.replace('<article class="card">', '<article class="card" data-slug="__SLUG__">')
    for p in PRODUCTS:
        body = body.replace(f'data-slug="__SLUG__"><div class="card-img"><a href="san-pham/{p["slug"]}.html"',
                            f'data-slug="{p["slug"]}"><div class="card-img"><a href="san-pham/{p["slug"]}.html"')
    return page(SITE['name'] + ' · Cờ Tướng · Cờ Úp · Engine', body, desc=SITE['tagline'])


def product_page(p):
    who = ''.join(f'<div>{e(x)}</div>' for x in p['for_whom'])
    feats = ''.join(f'<div class="feat-item"><h4>{e(f["title"])}</h4><p>{e(f["detail"])}</p></div>' for f in p['features'])
    pkgs = ''.join(f'<div class="pkg-item"><b>{e(x["price"])}</b><span style="color:var(--gold2);font-weight:700;display:block;margin-bottom:5px">{e(x["name"])}</span><span>{e(x["detail"])}</span></div>' for x in p['packages'])
    specs = ''.join(f'<div><small>{e(k)}</small><b>{e(v)}</b></div>' for k, v in p['specs'].items())
    related = ''.join(card(x, '../') for x in [y for y in PRODUCTS if y['slug'] != p['slug']][:4])
    demo_href = f'../thu/{p["slug"]}.html'
    demo_note = ('Trang thử gọi nước đi từ server Termux / Windows Server của bạn — engine không nằm trên trình duyệt.'
                 if p['demo_mode'] == 'server' else
                 'Trải nghiệm trực tiếp trên trình duyệt, không cần cài đặt.')
    body = f'''<div class="wrap">
<div class="crumb"><a href="../index.html">Trang chủ</a> › <a href="../index.html#san-pham">Sản phẩm</a> › {e(p['brand'])}</div>
<section class="prod-hero">
 <div>
  <div class="card-brand">{e(p['brand'])} · {e(p['badge'])}</div>
  <h1>{e(p['name'])}</h1>
  <div class="prod-price">{e(p['price'])}</div>
  <p style="color:var(--muted);font-size:15px">{e(p['short'])}</p>
  <div class="prod-meta">💬 Liên hệ mua / hỗ trợ: <b style="color:var(--text)">Zalo {HOTLINE}</b> · {e(p['specs'].get('Bản quyền','Hỗ trợ 1-1'))}</div>
  <div class="btnrow">{zalo_link('MUA NGAY QUA ZALO')}{call_link()}<a class="btn btn-ghost" href="{demo_href}">▶ TRẢI NGHIỆM</a></div>
 </div>
 <img src="../{p['image']}" alt="{e(p['name'])}">
</section>

<div class="panel"><h2>Phù hợp với nhu cầu nào?</h2><div class="who">{who}</div></div>
<div class="panel"><h2>Chức năng chi tiết</h2><p class="hint" style="margin:0 0 14px">Mô tả rõ ràng để bạn chọn đúng gói. Cần tư vấn thêm, nhắn Zalo <b>{HOTLINE}</b>.</p><div class="feat">{feats}</div></div>
<div class="panel"><h2>Gói & bảng giá</h2><div class="pkg">{pkgs}</div></div>
<div class="panel"><h3>Thông số & hỗ trợ</h3><div class="specs">{specs}</div></div>
<div class="panel"><h2>Trải nghiệm bản web</h2>
 <p style="color:var(--muted);font-size:14px;margin:0 0 14px">{demo_note}</p>
 <div class="btnrow"><a class="btn btn-gold" href="{demo_href}">▶ Mở trang trải nghiệm {e(p['brand'])}</a>{zalo_link('Hỏi tư vấn', 'btn btn-zalo')}</div>
</div>
<div class="panel"><h3>Nguồn tham khảo</h3>
 <p style="color:var(--muted);font-size:13px;margin:0">Ảnh & nội dung tham khảo: <a href="{e(p['source']['url'])}" target="_blank" rel="noopener" style="color:var(--gold2)">{e(p['source']['name'])}</a> · <a href="../index.html#nguon" style="color:var(--gold2)">Xem tất cả nguồn</a></p>
</div>
<section><div class="sec-head"><div><h2>Sản phẩm khác</h2></div></div><div class="grid">{related}</div></section>
</div>'''
    return page(p['name'] + ' · ' + SITE['name'], body, depth=1, active='sanpham', desc=p['short'])


def demo_page(p):
    cfg = {
        'demoMode': p['demo_mode'],
        'demoUp': bool(p['demo_up']),
        'defaultServer': SITE['default_server'],
        'productName': p['name'],
        'slug': p['slug'],
    }
    uprow = '''<div id="upRow" style="display:none;margin-top:10px">
      <label class="lbl">Chế độ Cờ Úp (giấu quân máy)</label>
      <label style="font-size:13px;color:var(--text);display:flex;gap:8px;align-items:center">
        <input type="checkbox" id="upMode" checked> Giấu quân của máy cho đến khi ăn/quân lộ
      </label>
    </div>''' if p['demo_up'] else ''
    server_help = f'''
<div class="panel">
 <h3>Kết nối server trên điện thoại (Termux)</h3>
 <p class="hint">Bản demo này không chứa engine trong trình duyệt. Điền địa chỉ server Termux vào ô bên trên (ví dụ <code>http://192.168.1.20:8080</code> hoặc <code>https://xxx.trycloudflare.com</code>), rồi bấm <b>Kiểm tra kết nối</b>.</p>
 <ol class="hint" style="padding-left:18px;margin:8px 0">
  <li>Mở Termux trên điện thoại, chạy <code>bash setup-termux.sh</code> (file trong thư mục <code>termux/</code>).</li>
  <li>Server lắng nghe cổng <code>8080</code>, các endpoint: <code>/health</code>, <code>/bestmove</code>, <code>/book</code>, <code>/analyze</code>.</li>
  <li>Cùng mạng Wi-Fi: dùng <code>http://&lt;IP điện thoại&gt;:8080</code>. Từ website HTTPS ngoài mạng: cần tunnel HTTPS (Cloudflare Tunnel) để trình duyệt không chặn mixed content.</li>
  <li>Nếu muốn thử giao diện ngay khi chưa bật server, bấm <b>Chạy bằng trình duyệt</b> (chỉ dùng để xem luật & bàn cờ).</li>
 </ol>
 <p class="hint">Cần hỗ trợ dựng server? Nhắn Zalo <a href="{ZALO}" target="_blank" rel="noopener" style="color:var(--gold2)">{HOTLINE}</a>.</p>
</div>''' if p['demo_mode'] == 'server' else f'''
<div class="panel">
 <h3>Về trang trải nghiệm này</h3>
 <p class="hint">Bản thử chạy ngay trong trình duyệt: đủ luật cờ tướng (9×10, cung tướng, cản mã, pháo ăn qua ngòi, đối tướng, chiếu hết), có kho khai cuộc và tìm nước đi theo 4 mức độ. Bạn có thể chuyển sang <b>Chế độ Server Termux</b> để thử cơ chế gọi nước từ điện thoại.</p>
 <p class="hint">Muốn bản đầy đủ / auto / book nâng cao? Nhắn Zalo <a href="{ZALO}" target="_blank" rel="noopener" style="color:var(--gold2)">{HOTLINE}</a>.</p>
</div>'''
    body = f'''<div class="wrap">
<div class="crumb"><a href="../index.html">Trang chủ</a> › <a href="../san-pham/{p['slug']}.html">{e(p['brand'])}</a> › Trải nghiệm</div>
<div class="sec-head"><div>
 <h2>Trải nghiệm · {e(p['brand'])}</h2>
 <p>{e(p['name'])}</p>
</div>
<div class="btnrow">{zalo_link('MUA NGAY', 'btn btn-zalo btn-sm')}<a class="btn btn-ghost btn-sm" href="../san-pham/{p['slug']}.html">← Chi tiết</a></div>
</div>
<div class="demo-wrap">
 <div class="board-card"><canvas id="board" class="board" width="450" height="500"></canvas>
   <div class="row" style="margin-top:12px">
     <button class="btn btn-ghost btn-sm" id="btnNew">Ván mới</button>
     <button class="btn btn-ghost btn-sm" id="btnUndo">Lùi nước</button>
     <button class="btn btn-ghost btn-sm" id="btnHint">Gợi ý</button>
     <button class="btn btn-ghost btn-sm" id="btnCheck">Kiểm tra chiếu</button>
   </div>
 </div>
 <div class="demo-panel">
  <div class="status"><span class="dot on"></span><span id="status">Đang tải bàn cờ…</span><div id="kv" style="margin-top:8px"></div></div>
  <div class="panel" style="margin:0">
   <label class="lbl">Nền tính nước</label>
   <select id="mode"><option value="browser">Trình duyệt (thử ngay)</option><option value="server">Server Termux / Windows</option></select>
   <div style="height:10px"></div>
   <label class="lbl">Bạn cầm</label>
   <select id="player"><option value="r">Đỏ (đi trước)</option><option value="b">Đen</option></select>
   <div style="height:10px"></div>
   <label class="lbl">Mức độ / độ sâu</label>
   <select id="level"><option value="1">1 · Nhanh</option><option value="2" selected>2 · Cân bằng</option><option value="3">3 · Khai cuộc + sâu</option><option value="4">4 · Sâu nhất</option></select>
   <div style="height:10px"></div>
   <label class="lbl">Địa chỉ server (Termux / Windows Server)</label>
   <div class="row" style="flex-wrap:nowrap"><input type="text" id="serverUrl" placeholder="http://192.168.1.20:8080"><button class="btn btn-ghost btn-sm" id="btnRefresh">Kiểm tra</button></div>
   {uprow}
   <div class="row" style="margin-top:10px"><button class="btn btn-ghost btn-sm" id="btnFallback">Chạy bằng trình duyệt</button></div>
  </div>
  <div class="panel" style="margin:0"><h3>Lịch sử nước đi</h3><div class="moves" id="moves"></div><div class="hint" id="hint" style="margin-top:8px"></div></div>
 </div>
</div>
{server_help}
<div class="cart-note" style="margin-bottom:26px">
 <b>Mua / hỗ trợ cài đặt: Zalo {HOTLINE}</b> · Nhắn Zalo để được tư vấn gói phù hợp, hướng dẫn cài phần mềm, kết nối server và chỉnh cấu hình.
</div>
</div>'''
    return page(f'Trải nghiệm {p["brand"]} · {SITE["name"]}', body, depth=1, active='thu', desc=p['short']) \
        .replace('</body>', f'<script>window.DEMO_CONFIG = {json.dumps(cfg, ensure_ascii=False)};</script>\n<script src="../js/xiangqi.js"></script>\n<script src="../js/engine.js"></script>\n<script src="../js/demo.js"></script>\n</body>')


def main():
    os.makedirs(os.path.join(ROOT, 'san-pham'), exist_ok=True)
    os.makedirs(os.path.join(ROOT, 'thu'), exist_ok=True)
    open(os.path.join(ROOT, 'index.html'), 'w', encoding='utf-8').write(index_page())
    for p in PRODUCTS:
        open(os.path.join(ROOT, 'san-pham', p['slug'] + '.html'), 'w', encoding='utf-8').write(product_page(p))
        open(os.path.join(ROOT, 'thu', p['slug'] + '.html'), 'w', encoding='utf-8').write(demo_page(p))
    print('Generated', 1 + 2 * len(PRODUCTS), 'pages')


if __name__ == '__main__':
    main()
