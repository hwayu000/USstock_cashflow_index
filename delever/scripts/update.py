# -*- coding: utf-8 -*-
"""去槓桿指數：抓資料 → 算指數與回測 → 寫 data/data.js、data.json、history.js → 有事件才推 Telegram。
抓取、百分位、AUC、分區沿用 borrow/scripts/update.py，定義只有一份。任何來源缺資料就中止，不覆蓋上次結果。
"""
import bisect, html, importlib.util, io, json, math, os, re, statistics as st, sys, urllib.parse, zipfile
from datetime import date, datetime, timedelta, timezone
sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOP = os.path.dirname(ROOT)
DATA_DIR = os.path.join(ROOT, "data")
_sp = importlib.util.spec_from_file_location("borrow_update", os.path.join(TOP, "borrow", "scripts", "update.py"))
B = importlib.util.module_from_spec(_sp)
_sp.loader.exec_module(B)
B.BTN_TEXT = "開去槓桿雷達"
TG = os.path.join(DATA_DIR, "tg.json")

# ── 回測前寫定的參數 ──
HORIZONS = (21, 63)
RV_DAYS, VC_TARGET, VC_CAP, VC_LB = 21, 10.0, 150.0, 10   # 波動控制：21 日實際波動、目標 10%、上限 150%、看 10 日變化
VC_CUT = -20                                              # 10 日內理論部位降 20 個百分點＝機械式減碼
FINRA_URL = "https://www.finra.org/sites/default/files/2021-03/margin-statistics.xlsx"
FINRA_COPY = "https://hwayu000.github.io/USstock_cashflow_index/delever/data/finra.json"   # 本站每日從 FINRA 取得的同一份月資料
FINRA_DAY = 25            # 某月資料以次月 25 日才算看得到，避免用到未來
CLOUD = [("微軟", "0000789019", "PaymentsToAcquirePropertyPlantAndEquipment"), ("Alphabet", "0001652044", "PaymentsToAcquirePropertyPlantAndEquipment"),
         ("亞馬遜", "0001018724", "PaymentsToAcquireProductiveAssets"), ("Meta", "0001326801", "PaymentsToAcquirePropertyPlantAndEquipment")]
FIX = {("^MOVE", "2023-03-15"): 198.71}   # Yahoo 重複前一日 169.65；ICE 當日收盤 198.71
STALE = {"daily": 5, "FINRA": 60, "SEC": 130}


def get_bytes(url, ua=B.UA):
    import time, urllib.request
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=ua), timeout=60) as r:
                return r.read()
        except Exception as e:
            err = e
            time.sleep(2 * (i + 1))
    raise err


def yahoo(sym):
    s = {r["d"]: r["c"] for r in B.yh.closed(B.yh.daily(sym, "1995-12-26"))}
    s.update({d: v for (k, d), v in FIX.items() if k == sym and d in s})
    if len(s) < 3000:
        raise RuntimeError(f"{sym} 只有 {len(s)} 筆")
    return s


def finra_posted():
    """FINRA 檔案上架日（HTTP Last-Modified，美東日期）。上架隔日起才認列，避免程式晚跑就晚認。"""
    import email.utils, urllib.request
    with urllib.request.urlopen(urllib.request.Request(FINRA_URL, headers=B.UA, method="HEAD"), timeout=60) as r:
        t = email.utils.parsedate_to_datetime(r.headers["Last-Modified"])
    return t.astimezone(timezone(timedelta(hours=-5))).strftime("%Y-%m-%d")


def finra():
    """{月份: (融資借款, 現金帳戶貸方餘額)}，單位百萬美元。"""
    z = zipfile.ZipFile(io.BytesIO(get_bytes(FINRA_URL)))
    names = z.namelist()
    strip = lambda x: re.sub("<[^>]+>", "", x)
    ss = [strip(x) for x in re.findall(r"<si>(.*?)</si>", z.read("xl/sharedStrings.xml").decode(), re.S)] if "xl/sharedStrings.xml" in names else []
    x = z.read(next(n for n in names if "worksheets/sheet" in n)).decode()
    out, head = {}, None
    for row in re.findall(r"<row.*?</row>", x, re.S):
        c = []
        for at, v in re.findall(r'<c r="[A-Z]+\d+"([^>]*?)(?:/>|>(.*?)</c>)', row, re.S):
            m = re.search(r"<v>(.*?)</v>", v or "")
            c.append(ss[int(m.group(1))] if m and 't="s"' in at else m.group(1) if m else strip(v or ""))
        if c and re.fullmatch(r"\d{4}-\d\d", c[0]):
            out[c[0]] = (float(c[1].replace(",", "")), float(c[2].replace(",", "")) if len(c) > 2 and c[2] else None)
        elif c and head is None and any("Debit" in h for h in c):
            head = c
    if not head or "Debit" not in head[1] or "Cash" not in head[2]:
        raise RuntimeError(f"FINRA 欄位變了：{head}")
    if len(out) < 300:
        raise RuntimeError(f"FINRA 只有 {len(out)} 個月")
    return out


def finra_load():
    """(月資料, 上架日)。FINRA 擋部分主機的連線：直連成功就存一份，失敗改讀本站已取得的那份，兩邊都失敗才中止。"""
    try:
        fin, posted = finra(), finra_posted()
    except Exception as e:
        print("[warn] FINRA 直連失敗，改讀本站存檔：", str(e)[:120])
        j = json.loads(get_bytes(FINRA_COPY))
        fin, posted = {m: tuple(v) for m, v in j["rows"].items()}, j["posted"]
        if len(fin) < 300:
            raise RuntimeError(f"FINRA 存檔只有 {len(fin)} 個月")
        return fin, posted
    with open(os.path.join(DATA_DIR, "finra.json"), "w", encoding="utf-8") as f:
        json.dump({"posted": posted, "rows": fin}, f, separators=(",", ":"))
    return fin, posted


def capex():
    """四家合計單季資本支出（十億美元）。申報是年初累計值，相減還原單季；四家都公布的季度才列。"""
    days = lambda a, b: (date.fromisoformat(b) - date.fromisoformat(a)).days
    each = {}
    for name, cik, tag in CLOUD:
        j = json.loads(get_bytes(f"https://data.sec.gov/api/xbrl/companyconcept/CIK{cik}/us-gaap/{tag}.json", B.API_UA))
        val = {}
        for u in j["units"]["USD"]:
            if "start" in u and ((u["start"], u["end"]) not in val or u["filed"] > val[(u["start"], u["end"])][1]):
                val[(u["start"], u["end"])] = (u["val"], u["filed"])
        q = {b: v / 1e9 for (a, b), (v, _) in val.items() if 80 <= days(a, b) <= 100}
        for (a, b), (v, _) in sorted(val.items(), key=lambda k: k[0][1]):
            if b in q or days(a, b) < 150:
                continue
            prev = [pv for (pa, pb), (pv, _) in val.items() if pa == a and 80 <= days(pb, b) <= 100]
            if prev:
                q[b] = (v - prev[0]) / 1e9
        each[name] = q
    ks = sorted(set.intersection(*(set(q) for q in each.values())))[-13:]
    if len(ks) < 9:
        raise RuntimeError(f"SEC 只湊到 {len(ks)} 季")
    for a, b in zip(ks, ks[1:]):
        if not 80 <= days(a, b) <= 100:
            raise RuntimeError(f"SEC 季度不連續：{a} → {b}")
    tot = [sum(each[n][k] for n in each) for k in ks]
    return [{"q": k, "v": round(tot[i], 1), "g": round((tot[i] / tot[i - 1] - 1) * 100, 1), "by": {n: round(each[n][k], 1) for n in each}} for i, k in enumerate(ks) if i]


def main():
    spx, move = yahoo("^GSPC"), yahoo("^MOVE")
    (fin, posted), cap = finra_load(), capex()
    dates = sorted(spx)
    C = [spx[d] for d in dates]
    months = sorted(fin)

    def visible(m):
        y, k = map(int, m.split("-"))
        y, k = (y + 1, 1) if k == 12 else (y, k + 1)
        return f"{y}-{k:02d}-{FINRA_DAY}"
    # 回測一律以次月 25 日認列；實際提早公布時，從檔案上架的下一個交易日起認列
    sf = os.path.join(DATA_DIR, "state.json")
    seen = json.load(open(sf, encoding="utf-8")) if os.path.exists(sf) else {}
    for m in months:
        if visible(m) > dates[-1]:
            seen.setdefault(m, next((d for d in dates if d > posted), dates[-1]))
    vis = [min(visible(m), seen.get(m, "9999")) for m in months]

    rows, mv = [], None
    for i, d in enumerate(dates):
        mv = move.get(d, mv)
        k = bisect.bisect_right(vis, d) - 1
        debit, cash = fin[months[k]] if k >= 0 else (None, None)
        d3 = (debit / fin[months[k - 3]][0] - 1) * 100 if k >= 3 else None
        yoy = (debit / fin[months[k - 12]][0] - 1) * 100 if k >= 12 else None
        rv = st.pstdev([math.log(C[j] / C[j - 1]) for j in range(i - RV_DAYS + 1, i + 1)]) * math.sqrt(252) * 100 if i >= RV_DAYS else None
        rows.append({"d": d, "spx": C[i], "move": mv, "m": months[k] if k >= 0 else None, "d3": d3, "yoy": yoy, "ratio": debit / cash if debit and cash else None,
                     "vc": min(VC_CAP, VC_TARGET / rv * 100) if rv else None})
    for i, r in enumerate(rows):
        p = rows[i - VC_LB] if i >= VC_LB else None
        r["vcd"] = r["vc"] - p["vc"] if p and r["vc"] is not None and p["vc"] is not None else None
        for h in HORIZONS:
            r[f"f{h}"] = (min(C[i + 1:i + 1 + h]) / C[i] - 1) * 100 if i + h < len(C) else None
    neg = lambda v: None if v is None else -v
    for key, f in {"Mp": lambda r: r["move"], "Dp": lambda r: neg(r["d3"]), "Rp": lambda r: r["ratio"], "Yp": lambda r: r["yoy"], "Vp": lambda r: neg(r["vcd"])}.items():
        for r, v in zip(rows, B.rolling_pct([(r["d"], f(r)) for r in rows])):
            r[key] = v
    for r in rows:
        r["score"] = (r["Mp"] + r["Dp"]) / 2 if None not in (r["Mp"], r["Dp"]) else None

    bt = [r for r in rows if r["score"] is not None and r["f21"] is not None]
    rate = lambda rs, h, th: round(100 * sum(r[f"f{h}"] <= th for r in rs if r[f"f{h}"] is not None) / max(1, sum(r[f"f{h}"] is not None for r in rs)), 1)
    bins = [{"name": n, "lo": lo, "hi": hi, "n": len(x), "share": round(100 * len(x) / len(bt), 1), "d5": rate(x, 21, -5), "d10": rate(x, 21, -10), "d10q": rate(x, 63, -10)}
            for lo, hi, n in B.BINS for x in [[r for r in bt if lo <= r["score"] < hi]]]
    base = {"d5": rate(bt, 21, -5), "d10": rate(bt, 21, -10), "d10q": rate(bt, 63, -10)}
    per = []
    for name, rs in (("全期", bt), (f"{bt[0]['d'][:4]}–2015", [r for r in bt if r["d"] < "2016"]), ("2016 起", [r for r in bt if r["d"] >= "2016"])):
        lab = lambda h, th: [None if r[f"f{h}"] is None else r[f"f{h}"] <= th for r in rs]
        per.append({"name": name, "n": len(rs), "from": rs[0]["d"],
                    "auc": {k: [B.auc([r[k] for r in rs], lab(21, -5)), B.auc([r[k] for r in rs], lab(21, -10)), B.auc([r[k] for r in rs], lab(63, -10))] for k in ("score", "Mp", "Dp", "Vp", "Rp", "Yp")}})
    # 相鄰日看的是幾乎同一段行情：相隔超過 60 個交易日才算新的一段
    hit = [i for i, r in enumerate(bt) if r["score"] >= 75 and r["f21"] <= -10]
    eps = sum(1 for k, i in enumerate(hit) if k == 0 or i - hit[k - 1] > 60)

    # 每個警示當天之後的實際表現：推播與頁面用同一份，決定哪些值得單獨提醒
    def after(f):
        rs = [r for r in bt if f(r)]
        return {"share": round(100 * len(rs) / len(bt), 1), "d5": rate(rs, 21, -5), "d10": rate(rs, 21, -10)}
    perf = {"hi": after(lambda r: r["score"] >= 75), "mid": after(lambda r: r["score"] >= 60),
            "margin": after(lambda r: r["d3"] < 0), "vc": after(lambda r: r["vcd"] <= VC_CUT)}
    hz = B.hizone.summary([(r["d"], r["score"], r["spx"]) for r in rows], since=bt[0]["d"])

    L = rows[-1]
    prev = next(r for r in reversed(rows[:-1]) if r["score"] is not None)
    band = B.band_of(L["score"])
    ser = lambda k, n, nd: [[r["d"], round(r[k], nd)] for r in rows[-n:] if r[k] is not None]
    mon = [[f"{m}-01", v] for m, v in ((m, fin[m]) for m in months[-60:])]
    sig = {"score": round(L["score"], 1), "scorePrev": round(prev["score"], 1), "band": band, "M": round(L["Mp"], 1), "D": round(L["Dp"], 1),
           "move": round(L["move"], 1), "d3": round(L["d3"], 1), "month": L["m"], "monthNew": L["m"] != prev["m"], "dM": round((L["Mp"] - prev["Mp"]) / 2, 1), "dD": round((L["Dp"] - prev["Dp"]) / 2, 1), "ratio": round(L["ratio"], 2), "ratioP": round(L["Rp"], 0), "yoy": round(L["yoy"], 1),
           "vc": round(L["vc"], 0), "vcd": round(L["vcd"], 0), "moveS": ser("move", 130, 1), "vcS": ser("vc", 130, 0),
           "debitS": [[d, round(v[0] / 1e6, 3)] for d, v in mon], "ratioS": [[d, round(v[0] / v[1], 2)] for d, v in mon if v[1]]}
    slow = len(cap) >= 3 and cap[-1]["g"] < cap[-2]["g"] < cap[-3]["g"]
    A = lambda id_, name, rule, on, now: {"id": id_, "name": name, "rule": rule, "on": bool(on), "now": now, "kind": "bad"}
    sc = f"{L['score']:.0f}（{B.BINS[band][2]}）"
    alerts = [A("hi", "指數進入高區", "去槓桿指數 ≥ 75", L["score"] >= 75, sc), A("mid", "指數偏高", "去槓桿指數 ≥ 60", L["score"] >= 60, sc),
              A("margin", "融資餘額縮水", "融資餘額 3 個月變化 < 0", L["d3"] < 0, f"{L['m']}　{L['d3']:+.1f}%"),
              A("vc", "波動控制資金減碼", f"理論部位 {VC_LB} 日內降 ≥ {-VC_CUT} 個百分點", L["vcd"] <= VC_CUT, f"{L['vcd']:+.0f} 個百分點"),
              A("capex", "雲端資本支出放緩", "季增率連續兩季下降", slow, f"{cap[-2]['g']:+.1f}% → {cap[-1]['g']:+.1f}%")]
    sources = [{"name": "S&P 500、MOVE 債市波動", "src": "Yahoo Finance 日收盤", "asof": min(max(spx), max(move)), "k": "daily"},
               {"name": "融資借款與現金帳戶餘額", "src": "FINRA Margin Statistics 月報", "asof": ((datetime.strptime(months[-1] + "-28", "%Y-%m-%d") + timedelta(days=4)).replace(day=1) - timedelta(days=1)).strftime("%Y-%m-%d"), "k": "FINRA"},
               {"name": "四大雲端資本支出", "src": "SEC EDGAR XBRL 季報", "asof": cap[-1]["q"], "k": "SEC"}]
    now = datetime.now(timezone.utc)
    stale = [s["name"] for s in sources if (now - datetime.strptime(s["asof"], "%Y-%m-%d").replace(tzinfo=timezone.utc)).days > STALE[s.pop("k")]]
    out = {"updated": now.strftime("%Y-%m-%d %H:%M UTC"), "asof": L["d"], "sig": sig, "alerts": alerts, "capex": cap, "bins": B.BINS,
           "cal": {"bins": bins, "base": base, "periods": per, "eps": eps, "perf": perf}, "hz": hz, "sources": sources, "stale": stale}
    os.makedirs(DATA_DIR, exist_ok=True)
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    hist = {"score": [[r["d"], round(r["score"], 1)] for r in rows if r["score"] is not None], "spx": [[r["d"], round(r["spx"], 2)] for r in rows if r["score"] is not None]}
    for fn, txt in (("state.json", dump(seen)), ("data.json", dump(out)), ("data.js", f"window.DELEVER={dump(out)};"), ("history.js", f"window.DELEVER_HIST={dump(hist)};")):
        with open(os.path.join(DATA_DIR, fn), "w", encoding="utf-8") as f:
            f.write(txt)
    print(f"[ok] {L['d']} 去槓桿指數 {L['score']:.1f}｜MOVE {L['move']:.1f} 第 {L['Mp']:.0f}｜融資 3 月 {L['d3']:+.1f}% 第 {L['Dp']:.0f}｜借款/現金 {L['ratio']:.2f}｜波動控制 {L['vc']:.0f}%（{L['vcd']:+.0f}）")
    for b in bins: print("  ", b)
    print("  ", base, "命中段數", eps)
    for p in per: print("   AUC", p["name"], p["n"], p["auc"])
    print("   資本支出", [(c["q"], c["v"], c["g"]) for c in cap[-5:]], "停更", stale)
    notify(out)


def notify(out):
    """只在有事件時推：區間變化、融資月資料換月後正負號改變、停更與恢復。首次進高區另推一則警報。
    波動控制減碼與雲端資本支出只列在內文：前者觸發後的跌幅與平常相近，後者沒有回測。沒設 token 時只印出，不送出。"""
    E, s, bins, base = html.escape, out["sig"], out["cal"]["bins"], out["cal"]["base"]
    try:
        with open(TG, encoding="utf-8") as f:
            old = json.load(f)
    except (OSError, ValueError):
        old = {}
    new = {"band": s["band"], "month": s["month"], "stale": out["stale"], **{a["id"]: a["on"] for a in out["alerts"]}}
    with open(TG, "w", encoding="utf-8") as f:
        json.dump(new, f, ensure_ascii=False)
    name = lambda b: B.BINS[b][2]
    tok, chat, url = B._token(), os.environ.get("TG_CHAT_ID"), os.environ.get("DASHBOARD_URL")
    now_l, hist_l = B.hizone.lines(out["hz"])
    cb, sc, bn = bins[s["band"]], s["score"], name(s["band"])

    if old.get("band") is not None and old["band"] < 3 and s["band"] == 3:
        al = ["🚨 <b>去槓桿指數首次進入「高」區</b>", f"{name(old['band'])} → <b>高</b>：{sc:.0f}／100（門檻 75）",
              f"歷史上進入高區後 21 日內 SPX 跌超過 10% 的比例 {cb['d10']:.1f}%（全期平均 {base['d10']:.1f}%）"]
        al += [E(x) for x in now_l] + ["", "<b>歷史上進入高區之後</b>"] + ["・" + E(x) for x in hist_l]
        if tok and chat:
            try:
                print("[tg] 已推高區警報", B._send(tok, chat, "\n".join(al)))
            except Exception as e:
                print("[tg] 高區警報失敗：", str(e)[:160])
        else:
            print("[tg] 預定高區警報：\n" + "\n".join(al))

    bells = []
    if old.get("band") is not None and old["band"] != s["band"]:
        bells.append(f"🔔 區間變化：{name(old['band'])} → <b>{bn}</b>")
    margin = "margin" in old and old["margin"] != new["margin"]
    changed = bool(bells) or margin or ("stale" in old and sorted(old["stale"]) != sorted(out["stale"]))
    if old.get("month") and old["month"] != s["month"]:
        bells.append(f"📅 融資月資料更新到 {s['month'].replace('-', '/')}" + (f"，指數當日變動中有 {s['dD']:+.1f} 點來自這次更新" if s["monthNew"] else ""))
    flips = [a for a in out["alerts"] if a["id"] in old and old[a["id"]] != a["on"]]
    on = [a for a in out["alerts"] if a["on"] and not (a["id"] == "mid" and s["band"] >= 3)]
    dlt = f"（前一日 {s['scorePrev']:.0f}）"
    comps = [("債市波動", s["M"], f"MOVE {s['move']:.0f}"), ("融資縮水", s["D"], f"3 個月 {s['d3']:+.1f}%（{s['month'].replace('-', '/')}）")]
    side = [("波動控制理論部位", f"{s['vc']:.0f}%", f"10 日 {s['vcd']:+.0f} 個百分點"), ("融資借款／現金", f"{s['ratio']:.2f}", f"5 年第 {s['ratioP']:.0f} 百分位"),
            ("雲端資本支出季增率", f"{out['capex'][-1]['g']:+.1f}%", f"前一季 {out['capex'][-2]['g']:+.1f}%")]
    mark = lambda a: ("🔴" if a["on"] else "⚪") + f" {E(a['name'])}{'觸發' if a['on'] else '解除'}：{E(a['now'])}"
    hist1 = f"歷史上在「{bn}」區，21 日內 SPX 跌超過 10% 的比例 {cb['d10']:.1f}%（全期平均 {base['d10']:.1f}%）"

    # 文字版（Rich 失敗時的備援）
    t = [f"<b>去槓桿指數 {sc:.0f}／100（{bn}）</b>{dlt}"] + bells
    t += ["", B.emoji_gauge(sc), E("0 低 ─ 40 中 ─ 60 偏高（警示）─ 75 高（危險）─ 100"), hist1]
    t += ["", "<b>成分</b>（5 年百分位，┃ 為 75 警戒線）"]
    for n, p, ex in comps:
        t += [f"{B.zdot(p)} {n} <b>{p:.0f}</b>", f"<code>{B.pbar(p)}</code>", E(ex), ""]
    t += ["<b>參考</b>（不計入指數）"] + [f"{n} {v}　{E(ex)}" for n, v, ex in side]
    if flips:
        t += ["", "<b>變化</b>"] + [mark(a) for a in flips]
    t += [""] + (["<b>觸發中</b>"] + [f"• {E(a['name'])}：{E(a['now'])}" for a in on] if on else ["觸發中：無"])
    if out["stale"]:
        t += ["", f"⚠️ 資料停更：{E('、'.join(out['stale']))}"]
    if url:
        t += ["", E(url)]
    msg = "\n".join(t)

    # Rich Message 版
    nxt = next(((b, n) for b, n in ((40, "中"), (60, "偏高（警示）"), (75, "高（危險）")) if sc < b), None)
    gap = f"距「{nxt[1]}」線 {nxt[0]} 還差 <b>{nxt[0] - sc:.0f}</b>" if nxt else "已在最高區間"
    h = [f"<h3>{B.zdot(sc)} 去槓桿指數 {sc:.0f}／100</h3><p><mark>{bn}</mark>　{dlt}</p>"]
    if bells:
        h.append("<blockquote>" + "<br>".join(bells) + "</blockquote>")
    h.append("<table bordered compact><tr><th>低</th><th>中</th><th>偏高</th><th>高</th></tr><tr>"
             + "".join(f"<td align=\"center\">{B.zdot(sc) + ' ' + B.znum(sc) if s['band'] == k else f'{lo}–{hi}'}</td>"
                       for k, (lo, hi) in enumerate(((0, 40), (40, 60), (60, 75), (75, 100)))) + f"</tr></table><p>{gap}</p>")
    if s["band"] == 3 and hist_l:
        h.append("<h4>高區之後</h4>" + ("<ul>" + "".join(f"<li>{E(x)}</li>" for x in now_l) + "</ul>" if now_l else "")
                 + "<details open><summary>歷史上進入高區之後</summary><ul>" + "".join(f"<li>{E(x)}</li>" for x in hist_l) + "</ul></details>")
    h.append("<table bordered compact><caption>成分（5 年百分位，┃ 為 75 警戒線）</caption><tr><th>成分</th><th align=\"right\">百分位</th><th>依據</th></tr>"
             + "".join(f"<tr><td>{B.zdot(p)} {n}</td><td align=\"right\">{B.znum(p)}</td><td>{E(ex)}</td></tr>"
                       f"<tr><td colspan=\"3\"><code>{B.pbar(p)}</code></td></tr>" for n, p, ex in comps) + "</table>")
    h.append("<table bordered compact><caption>參考（不計入指數）</caption>" + "".join(f"<tr><td>{n}</td><td align=\"right\"><b>{v}</b></td><td>{E(ex)}</td></tr>" for n, v, ex in side) + "</table>")
    h.append(f"<details><summary>歷史對照：「{bn}」區</summary><p>21 日內 SPX 跌超過 10% 的比例 <b>{cb['d10']:.1f}%</b>、超過 5% 為 <b>{cb['d5']:.1f}%</b>"
             f"<br>全期平均 {base['d10']:.1f}%／{base['d5']:.1f}%</p></details>")
    if flips:
        h.append("<h4>變化</h4><ul>" + "".join(f"<li>{mark(a)}</li>" for a in flips) + "</ul>")
    h.append("<h4>觸發中</h4><ul>" + "".join(f"<li>{E(a['name'])}：{E(a['now'])}</li>" for a in on) + "</ul>" if on else "<p>觸發中：無</p>")
    if out["stale"]:
        h.append(f"<blockquote>⚠️ 資料停更：{E('、'.join(out['stale']))}</blockquote>")
    rich = "".join(h)

    if not (changed or os.environ.get("FORCE_DIGEST")):
        print("[tg] 無事件，不推播")
        return
    if not (tok and chat):
        print("[tg] 未設定 token／TG_CHAT_ID，預定推播內容：\n" + msg + "\n\n[rich]\n" + rich)
        return
    try:
        print("[tg] 已推播（Rich）", B._send_rich(tok, chat, rich))
    except Exception as e:
        print("[tg] Rich 推播失敗，改文字版：", str(e)[:160])
        print("[tg] 已推播", B._send(tok, chat, msg))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # 整個失敗也要通知，不靜默死掉
        tok, chat = B._token(), os.environ.get("TG_CHAT_ID")
        if tok and chat:
            B._send(tok, chat, html.escape(f"⚠️ 去槓桿雷達執行失敗：{str(e)[:300]}"))
        raise
