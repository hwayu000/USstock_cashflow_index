# -*- coding: utf-8 -*-
"""TG 推播圖卡：HTML＋CSS 排版 → 無頭 Chrome 截圖 → PNG。三支雷達共用。
Telegram 訊息本身不支援 CSS，所以把卡片畫成圖片，再以 sendPhoto 送出（下方掛 inline 按鈕）。
環境變數 CHROME：Chrome／Chromium 執行檔路徑（未設時依平台找常見位置）。
"""
import glob, html, os, shutil, subprocess, tempfile

E = html.escape
BAND_C = ["#00875a", "#946000", "#c2410c", "#e30613"]     # 低／中／偏高／高（與網站 --b0..b3 相同）
BAND_T = ["#e3f3ec", "#f6eedb", "#fbe6da", "#fde3e4"]
LV_C = {"red": "#e30613", "yellow": "#946000", "green": "#00875a", "gray": "#a3aab3"}

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#fff}
body{width:720px;font-family:"Archivo","Noto Sans TC","WenQuanYi Zen Hei","Microsoft JhengHei",sans-serif;color:#0f1114;
  -webkit-font-smoothing:antialiased}
.mono{font-family:"JetBrains Mono","Archivo",Consolas,monospace}
.card{padding:30px 34px 26px}
.top{display:flex;align-items:center;justify-content:space-between;padding-bottom:18px;border-bottom:1px solid #e4e7eb}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:19px;letter-spacing:.02em}
.brand svg{width:26px;height:26px}
.date{font-size:13px;color:#5c6570;background:#eceef1;border-radius:999px;padding:6px 12px}
.hero{display:flex;align-items:flex-end;gap:18px;margin-top:22px}
.big{font-size:112px;line-height:.86;font-weight:800;letter-spacing:-.04em}
.of{font-size:22px;color:#5c6570;font-weight:600;margin-bottom:6px}
.chip{display:inline-block;color:#fff;font-weight:800;font-size:22px;border-radius:999px;padding:6px 18px;margin-bottom:4px}
.side{margin-left:auto;text-align:right;margin-bottom:6px}
.side .k{font-size:13px;color:#5c6570}
.side .v{font-size:20px;font-weight:700;margin-top:2px}
.gauge{margin-top:24px;position:relative;height:44px}
.track{display:flex;height:12px;border-radius:999px;overflow:hidden;gap:3px}
.track i{display:block;height:100%}
.pin{position:absolute;top:-7px;width:4px;height:26px;background:#0f1114;border-radius:2px;transform:translateX(-2px)}
.ticks{position:relative;height:18px;margin-top:8px;font-size:12px;color:#5c6570}
.ticks span{position:absolute;transform:translateX(-50%)}
.ticks span:first-child{transform:none}.ticks span:last-child{transform:translateX(-100%)}
.sec{margin-top:22px}
.h{font-size:13px;font-weight:700;color:#5c6570;letter-spacing:.08em;margin-bottom:10px}
.layers{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.ly{border:1px solid #e4e7eb;border-radius:16px;padding:14px 14px 13px;position:relative;overflow:hidden}
.ly:before{content:"";position:absolute;left:0;top:0;bottom:0;width:5px;background:var(--c)}
.ly .n{font-size:12px;color:#a3aab3;font-weight:700}
.ly .t{font-size:14px;font-weight:700;margin-top:2px}
.ly .q{font-size:12px;color:#5c6570}
.ly .w{font-size:22px;font-weight:800;color:var(--c);margin-top:8px;line-height:1.15}
.ly .v{font-size:12.5px;color:#3b424b;margin-top:4px;line-height:1.35}
.bars{border:1px solid #e4e7eb;border-radius:16px;padding:6px 16px}
.bar{display:grid;grid-template-columns:150px 1fr 44px;align-items:center;gap:14px;padding:11px 0}
.bar+.bar{border-top:1px solid #eef0f3}
.bar .t{font-size:15px;font-weight:700}
.bar .s{font-size:12px;color:#5c6570;margin-top:2px}
.bar .r{position:relative;height:10px;background:#eceef1;border-radius:999px}
.bar .f{position:absolute;left:0;top:0;bottom:0;border-radius:999px}
.bar .cut{position:absolute;top:-5px;bottom:-5px;width:2px;background:#0f1114;opacity:.55}
.bar .p{font-size:22px;font-weight:800;text-align:right}
.al{display:flex;flex-direction:column;gap:8px}
.al div{display:flex;gap:10px;align-items:baseline;font-size:15px;line-height:1.4}
.al b{flex:none;width:9px;height:9px;border-radius:50%;background:#e30613;transform:translateY(-1px)}
.al .g{background:#00875a}
.al em{font-style:normal;color:#5c6570;margin-left:auto;white-space:nowrap;padding-left:12px}
.none{font-size:15px;color:#5c6570}
.note{margin-top:20px;padding:13px 16px;background:#f5f6f8;border-radius:14px;font-size:13.5px;color:#3b424b;line-height:1.55}
.note strong{color:#0f1114}
.foot{margin-top:16px;display:flex;justify-content:space-between;font-size:11.5px;color:#a3aab3}
.stats{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid #e4e7eb;border-radius:16px;overflow:hidden}
.st{padding:12px 14px}
.st+.st{border-left:1px solid #eef0f3}
.st .k{font-size:12px;color:#5c6570}
.st .v{font-size:24px;font-weight:800;margin-top:3px}
.st .s{font-size:11.5px;color:#5c6570;margin-top:1px}
.tl{margin-top:9px;font-size:13.5px;color:#3b424b}
.bell{margin-top:18px;border-radius:14px;padding:12px 16px;font-size:15px;font-weight:700;background:#fde3e4;color:#b8000c}
"""

LOGO = ('<svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="12" fill="none" stroke="#0f1114" stroke-width="1.5"/>'
        '<path d="M3.5 18.5c2 0 2.6-3.2 4-3.2s1.7 2.2 3 2.2 2-10.5 4.8-10.5 3.2 11.5 7.2 11.5" fill="none" stroke="#e30613" '
        'stroke-width="1.9" stroke-linecap="round"/></svg>')


def gauge(score, cuts=(40, 60, 75)):
    edges = (0,) + tuple(cuts) + (100,)
    segs = "".join(f'<i style="width:{edges[k + 1] - edges[k]}%;background:{BAND_T[k] if score < edges[k] or score >= edges[k + 1] else BAND_C[k]}"></i>'
                   for k in range(4))
    ticks = "".join(f'<span class="mono" style="left:{e}%">{e}</span>' for e in edges)
    return (f'<div class="gauge"><div class="track">{segs}</div>'
            f'<div class="pin" style="left:{max(0, min(100, score))}%"></div><div class="ticks">{ticks}</div></div>')


def card(spec):
    """spec：title, date, score, band(0-3), bandName, prev, bell, layers[(lv,num,name,q,verdict,value)],
    bars[(name,sub,p)], alerts[(kind,text,now)], note(HTML), foot"""
    sc, b = spec["score"], spec["band"]
    prev = spec.get("prev")
    side = ""
    if prev is not None:
        d = sc - prev
        side = (f'<div class="side"><div class="k">前一日</div><div class="v mono">{prev:.0f} '
                f'<span style="color:{"#e30613" if d > 0 else "#00875a"}">{"▲" if d > 0 else "▼" if d < 0 else "＝"}{abs(d):.1f}</span></div></div>')
    h = [f'<div class="card"><div class="top"><div class="brand">{LOGO}{E(spec["title"])}</div>'
         f'<div class="date mono">{E(spec["date"])}</div></div>']
    if spec.get("bell"):
        h.append(f'<div class="bell">{E(spec["bell"])}</div>')
    h.append(f'<div class="hero"><div class="big mono" style="color:{BAND_C[b]}">{sc:.0f}</div><div class="of">/ 100</div>'
             f'<div class="chip" style="background:{BAND_C[b]}">{E(spec["bandName"])}</div>{side}</div>')
    h.append(gauge(sc))
    if spec.get("trend"):
        h.append('<div class="sec"><div class="h">走勢</div><div class="stats">' + "".join(
            f'<div class="st"><div class="k">{E(k)}</div><div class="v mono" style="color:{c}">{E(v)}</div><div class="s">{E(sb)}</div></div>'
            for k, v, sb, c in spec["trend"]) + '</div>' + (f'<div class="tl">{spec["trendLine"]}</div>' if spec.get("trendLine") else "") + '</div>')
    if spec.get("layers"):
        h.append('<div class="sec"><div class="h">三層判讀　先排除管道，再看價格，最後定位信用</div><div class="layers">' + "".join(
            f'<div class="ly" style="--c:{LV_C.get(lv, "#a3aab3")}"><div class="n mono">{E(n)}</div><div class="t">{E(t)}</div>'
            f'<div class="q">{E(q)}</div><div class="w">{E(w)}</div><div class="v">{E(v)}</div></div>'
            for lv, n, t, q, w, v in spec["layers"]) + '</div></div>')
    if spec.get("bars"):
        rows = []
        for name, sub, p in spec["bars"]:
            c = BAND_C[3] if p >= 75 else BAND_C[2] if p >= 60 else BAND_C[1] if p >= 40 else BAND_C[0]
            rows.append(f'<div class="bar"><div><div class="t">{E(name)}</div><div class="s">{E(sub)}</div></div>'
                        f'<div class="r"><div class="f" style="width:{p:.0f}%;background:{c}"></div><div class="cut" style="left:75%"></div></div>'
                        f'<div class="p mono" style="color:{c}">{p:.0f}</div></div>')
        h.append(f'<div class="sec"><div class="h">成分　5 年百分位，黑線為 75 警戒</div><div class="bars">{"".join(rows)}</div></div>')
    al = spec.get("alerts") or []
    h.append('<div class="sec"><div class="h">觸發中</div>' + (
        '<div class="al">' + "".join(f'<div><b class="{"g" if k == "good" else ""}"></b><span>{E(t)}</span><em class="mono">{E(nw)}</em></div>'
                                     for k, t, nw in al) + '</div>' if al else '<div class="none">無</div>') + '</div>')
    if spec.get("note"):
        h.append(f'<div class="note">{spec["note"]}</div>')
    h.append(f'<div class="foot"><span>{E(spec.get("foot", ""))}</span><span>非投資建議</span></div></div>')
    return ('<!doctype html><html><head><meta charset="utf-8">'
            '<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700;800&family=JetBrains+Mono:wght@500;700;800'
            '&family=Noto+Sans+TC:wght@400;500;700;800&display=block" rel="stylesheet">'
            f'<style>{CSS}</style></head><body>{"".join(h)}</body></html>')


def _chrome():
    c = os.environ.get("CHROME")
    if c and os.path.exists(c):
        return c
    for pat in ("C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/chromium", "/usr/bin/google-chrome",
                "/opt/chromium/*/chrome-linux/headless_shell", "/opt/chromium/*/chrome-linux/chrome",
                "/opt/chromium/*/chrome-headless-shell-linux64/chrome-headless-shell"):
        for p in glob.glob(pat):
            return p
    raise FileNotFoundError("找不到 Chrome／Chromium，設定 CHROME 環境變數")


def render(html_text, out_png, width=720, scale=2):
    """截圖後裁掉底部空白。需要 Pillow；沒有就保留整張。"""
    tmp = tempfile.mkdtemp(prefix="tgcard-")
    src = os.path.join(tmp, "card.html")
    with open(src, "w", encoding="utf-8") as f:
        f.write(html_text)
    raw = os.path.join(tmp, "raw.png")
    cmd = [_chrome(), "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={tmp}/u",
           f"--window-size={width},2400", f"--force-device-scale-factor={scale}", "--virtual-time-budget=8000",
           f"--screenshot={raw}", "file://" + src.replace("\\", "/")]
    try:
        subprocess.run(cmd, check=True, capture_output=True, timeout=90)
        _crop(raw, out_png, scale)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return out_png


def _crop(raw, out_png, scale):
    try:
        from PIL import Image, ImageChops
        im = Image.open(raw).convert("RGB")
        bbox = ImageChops.difference(im, Image.new("RGB", im.size, (255, 255, 255))).getbbox()
        if bbox:
            im = im.crop((0, 0, im.width, min(im.height, bbox[3] + 26 * scale)))
        im.save(out_png, optimize=True)
    except ImportError:
        shutil.copyfile(raw, out_png)
