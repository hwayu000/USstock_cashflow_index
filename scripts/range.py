# -*- coding: utf-8 -*-
"""下一個交易日的振幅（最高減最低）：抓資料 → 樣本外回測與預估 → 寫 data/range.js、range.json → 事件前一日或振幅進高分位才推 Telegram。
只估走多大，不估方向。缺資料就中止，不覆蓋上次結果。事件日期存 data/events.json，每次用官方日程更新。
"""
import bisect, html, importlib.util, json, math, os, re, statistics as st, sys, time, urllib.parse
from datetime import date, datetime, timedelta, timezone
sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import yh  # noqa: E402


def module(name, *path):
    sp = importlib.util.spec_from_file_location(name, os.path.join(ROOT, *path))
    m = importlib.util.module_from_spec(sp)
    sp.loader.exec_module(m)
    return m


B = module("borrow_update", "borrow", "scripts", "update.py")
B.BTN_TEXT = "開總覽"

# ── 回測前寫定的參數 ──
START, FIRST, STEP = "2010-06-01", 1000, 63       # 前 1000 日只用來估係數，之後每 63 日重估一次
BAND = (.1, .9)                                   # 八成區間
HI, HI_DAYS = 90, 1260                            # 高分位門檻與比較期間（5 年）
ASSETS = [("spx", "S&P 500", "^GSPC", "VIX", None), ("nq", "NAS100", "^NDX", "VXN", None), ("gc", "GOLD", "GLD", "GVZ", "GC=F")]
EV = {"cpi": ("CPI", 10, 8.5), "nfp": ("非農就業", 50, 8.5), "fomc": ("利率決議", None, 14.0)}   # 名稱、FRED 編號、美東時間


# ── 日曆 ──
def easter(y):
    a, b, c = y % 19, y // 100, y % 100
    d = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    e = (32 + 2 * (b % 4) + 2 * (c // 4) - d - c % 4) % 7
    f = d + e - 7 * ((a + 11 * d + 22 * e) // 451) + 114
    return date(y, f // 31, f % 31 + 1)


def nth(y, m, wd, n):
    d = date(y, m, 1)
    return d + timedelta((wd - d.weekday()) % 7 + 7 * (n - 1))


def holidays(y):
    """紐約證交所固定休市日。元旦遇週六不補假，其餘遇週六提前、遇週日順延。"""
    def obs(d):
        return d - timedelta(1) if d.weekday() == 5 else d + timedelta(1) if d.weekday() == 6 else d
    mem = date(y, 5, 31)
    h = {nth(y, 1, 0, 3), nth(y, 2, 0, 3), easter(y) - timedelta(2), mem - timedelta(mem.weekday()), obs(date(y, 7, 4)),
         nth(y, 9, 0, 1), nth(y, 11, 3, 4), obs(date(y, 12, 25))}
    if date(y, 1, 1).weekday() != 5:
        h.add(obs(date(y, 1, 1)))
    if y >= 2022:
        h.add(obs(date(y, 6, 19)))
    return h


def is_open(d):
    return d.weekday() < 5 and d not in holidays(d.year)


def next_open(d):
    d += timedelta(1)
    while not is_open(d):
        d += timedelta(1)
    return d


def is_half(d):
    """美東 13:00 提早收盤：感恩節翌日、12/24、7/3。"""
    return is_open(d) and (d == nth(d.year, 11, 3, 4) + timedelta(1) or (d.month, d.day) == (12, 24)
                           or ((d.month, d.day) == (7, 3) and d.weekday() < 4))


def taipei(d, hour):
    """美東時間換台北時間（夏令時間 3 月第二個週日至 11 月第一個週日）。"""
    dst = nth(d.year, 3, 6, 2) <= d < nth(d.year, 11, 6, 1)
    return datetime(d.year, d.month, d.day) + timedelta(hours=hour + (12 if dst else 13))


# ── 事件日期 ──
def fomc_dates():
    t = re.sub(r"\s+", " ", re.sub("<[^>]+>", " ", B.get("https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm")))
    mon = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}
    heads = [(int(m[1]), m.end()) for m in re.finditer(r"(20\d\d) FOMC Meetings", t)]
    out = []
    for (y, s), e in zip(heads, [h[1] for h in heads[1:]] + [len(t)]):
        for m in re.finditer(r"\b((?:[A-Z][a-z]+/)?[A-Z][a-z]+) (\d+)-(\d+)\*? (?!\()", t[s:e]):
            k = mon.get(m[1].split("/")[-1][:3])
            if k:
                out.append(f"{y}-{k:02d}-{int(m[3]):02d}")
    return out


def fred_dates(rid, key):
    q = urllib.parse.urlencode({"release_id": rid, "api_key": key, "file_type": "json", "realtime_start": f"{date.today().year}-01-01",
                                "realtime_end": "9999-12-31", "include_release_dates_with_no_data": "true", "limit": 1000})
    ds = [x["date"] for x in json.loads(B.get("https://api.stlouisfed.org/fred/release/dates?" + q, tries=2, timeout=30))["release_dates"]]
    by = {}
    for d in sorted(ds):
        by.setdefault(d[:7], []).append(d)
    return [v[-1] if rid == 10 else v[0] for v in by.values()]   # CPI 二月另有季調修正日，取後者；非農另有年度基準修正日，取前者


def update_events():
    """整年日期齊全才取代存檔；官方日程還沒放滿的年份沿用存檔。回傳（日期, 沒更新到的項目）。"""
    path = os.path.join(DATA, "events.json")
    with open(path, encoding="utf-8") as f:
        ev = json.load(f)
    key, miss = os.environ.get("FRED_API_KEY", "").strip(), []
    for k, (name, rid, _) in EV.items():
        try:
            if rid and not key:
                miss.append(name)
                continue
            new, full = (fred_dates(rid, key), 12) if rid else (fomc_dates(), 8)
            years = {y for y in {d[:4] for d in new} if sum(d[:4] == y for d in new) == full}
            if not years:
                raise ValueError("日程不齊")
            ev[k] = sorted([d for d in ev[k] if d[:4] not in years] + [d for d in new if d[:4] in years])
        except Exception as e:
            miss.append(name)
            print(f"  [warn] {name} 日程沒更新：{re.sub('api_key=[^&]*', 'api_key=…', str(e))[:100]}")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(ev, f, separators=(",", ":"))
    # 沒更新到但存檔仍涵蓋未來 45 天內的日期：數據是有的，不算停更；只有存檔日程用完才回報
    horizon = (date.today() + timedelta(days=45)).isoformat()
    short = [EV[k][0] for k in EV if not ev.get(k) or max(ev[k]) < horizon]
    return ev, miss, short


# ── 模型 ──
def solve(A, b):
    n = len(b)
    M = [r[:] + [v] for r, v in zip(A, b)]
    for i in range(n):
        p = max(range(i, n), key=lambda r: abs(M[r][i]))
        M[i], M[p] = M[p], M[i]
        for r in range(n):
            if r != i:
                f = M[r][i] / M[i][i]
                M[r] = [x - f * y for x, y in zip(M[r], M[i])]
    return [M[i][n] / M[i][i] for i in range(n)]


def quant(xs, q):
    k = q * (len(xs) - 1)
    i = int(k)
    return xs[i] + (xs[min(i + 1, len(xs) - 1)] - xs[i]) * (k - i)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def walk(X, y):
    """逐段外推：每段只用之前的日子估係數與誤差分布。回傳樣本外預估、上下界，與用全部日子估的係數。"""
    k, n = len(X[0]), len(X)
    A, b, done, pred = [[0.0] * k for _ in range(k)], [0.0] * k, 0, {}

    def fit(upto):
        nonlocal done
        for i in range(done, upto):
            for p in range(k):
                b[p] += X[i][p] * y[i]
                for q in range(k):
                    A[p][q] += X[i][p] * X[i][q]
        done = upto
        w = solve(A, b)
        e = sorted(y[i] - dot(X[i], w) for i in range(upto))
        return w, quant(e, BAND[0]), quant(e, BAND[1])
    for s in range(FIRST, n, STEP):
        w, lo, hi = fit(s)
        for i in range(s, min(s + STEP, n)):
            f = dot(X[i], w)
            pred[i] = (f, f + lo, f + hi)
    return pred, fit(n)


def vol_index(C, name, day):
    """Cboe 官方檔；Yahoo 的同一指數有幾天收盤是錯的，只當備援。
    官方歷史檔隔天才補上當日收盤（台北早上那一班一定抓不到），缺的那一天改取 Cboe 官方延遲報價。"""
    try:
        V = C.cboe(name)
    except Exception as e:
        print(f"  [warn] Cboe {name} 抓不到，改用 Yahoo：{str(e)[:80]}")
        V = {r["d"]: r["c"] for r in yh.closed(yh.daily("^" + name, START))}
    if day not in V:
        try:
            q = json.loads(C.get(f"https://cdn-api.cboe.com/api/global/delayed_quotes/quotes/_{name}.json"))["data"]
            if str(q.get("last_trade_time", ""))[:10] == day and (q.get("close") or 0) > 0:
                V[day] = float(q["close"])
                print(f"  {name} {day} 收盤取自 Cboe 延遲報價 {V[day]}")
        except Exception as e:
            print(f"  [warn] Cboe {name} 延遲報價抓不到：{str(e)[:80]}")
    return V


def run(name, px, V, gex, ev, nxt):
    P = yh.closed(yh.daily(px, START))
    d = [r["d"] for r in P]
    rg = [None] + [(P[i]["h"] - P[i]["l"]) / P[i - 1]["c"] * 100 for i in range(1, len(P))]
    if d[-1] not in V:
        raise RuntimeError(f"{name} 的波動指數沒有 {d[-1]} 的收盤")
    gd = sorted(gex)

    def feat(i, n):
        j = bisect.bisect_right(gd, d[i]) - 1
        if d[i] not in V or j < 0 or (date.fromisoformat(d[i]) - date.fromisoformat(gd[j])).days > 5 or min(rg[i - 19:i + 1]) <= .02:
            return None
        return [1.0, math.log(V[d[i]] / math.sqrt(252)), math.log(st.fmean(rg[i - 4:i + 1])), math.log(st.fmean(rg[i - 19:i + 1])),
                float(gex[gd[j]] < 0)] + [float(n in ev[k]) for k in EV] + [float(is_half(date.fromisoformat(n)))]
    X, y, day = [], [], []
    for i in range(25, len(P) - 1):
        f = feat(i, d[i + 1]) if rg[i + 1] > .02 else None
        if f:
            X.append(f), y.append(math.log(rg[i + 1])), day.append(d[i + 1])
    now = feat(len(P) - 1, nxt)
    if now is None or len(X) < FIRST + 500:
        raise RuntimeError(f"{name} 資料不足")
    pred, (w, lo, hi) = walk(X, y)
    ks = sorted(pred)
    act, f = [math.exp(y[i]) for i in ks], [math.exp(pred[i][0]) for i in ks]
    m = st.fmean(y[i] for i in ks)
    r2 = 1 - sum((y[i] - pred[i][0]) ** 2 for i in ks) / sum((y[i] - m) ** 2 for i in ks)
    hit = sum(pred[i][1] <= y[i] <= pred[i][2] for i in ks) / len(ks) * 100
    med = st.median(abs(a - b) / b for a, b in zip(f, act)) * 100
    p = dot(now, w)
    rank = lambda j: sum(x < f[j] for x in f[j - HI_DAYS:j]) / HI_DAYS * 100
    hot = [act[j] for j in range(HI_DAYS, len(f)) if rank(j) >= HI]
    cold = act[HI_DAYS:]
    q = [math.exp(v) / math.exp(x[1]) for v, x in zip(y, X)]                    # 實際振幅 ÷ 波動指數換算的單日波動
    plain = st.fmean(a for a, x in zip(q, X) if not sum(x[5:]))
    mult = {k: round(st.fmean(a for a, x in zip(q, X) if x[5 + i]) / plain, 2) for i, k in enumerate(list(EV) + ["half"])}
    cnt = {k: int(sum(x[5 + i] for x in X)) for i, k in enumerate(list(EV) + ["half"])}
    r = lambda v: round(v, 3)
    return {"asof": d[-1], "close": r(P[-1]["c"]), "pred": r(math.exp(p)), "lo": r(math.exp(p + lo)), "hi": r(math.exp(p + hi)), "mid": r(st.median(rg[-HI_DAYS:])),
            "pct": round(sum(x < math.exp(p) for x in f[-HI_DAYS:]) / HI_DAYS * 100), "vol": r(V[d[-1]]), "gexNeg": bool(now[4]), "mult": mult, "cnt": cnt,
            "last": {"d": d[-1], "pred": r(f[-1]), "act": r(act[-1])} if day[ks[-1]] == d[-1] else None,
            "oos": {"from": day[ks[0]], "n": len(ks), "r2": round(r2, 2), "hit": round(hit, 1), "med": round(med), "hotN": len(hot), "hot": r(st.fmean(hot)), "all": r(st.fmean(cold))}}, w


def main():
    ev, miss, short = update_events()
    C = module("consensus_update", "consensus", "scripts", "update.py")
    gex = C.squeeze_gex()
    base = yh.closed(yh.daily("^GSPC", (date.today() - timedelta(20)).isoformat()))[-1]["d"]
    nxt = next_open(date.fromisoformat(base))
    sets, rows = {k: set(v) for k, v in ev.items()}, []
    for aid, name, px, vol, unit in ASSETS:
        a, w = run(name, px, vol_index(C, vol, base), gex, sets, nxt.isoformat())
        if a["asof"] != base:
            raise RuntimeError(f"{name} 最新收盤 {a['asof']}，S&P 500 是 {base}")
        ref = yh.closed(yh.daily(unit, (date.today() - timedelta(20)).isoformat()))[-1]["c"] if unit else a["close"]
        rows.append({"id": aid, "name": name, **a, "ref": round(ref, 2), "pts": [round(a[k] * ref / 100, 1) for k in ("pred", "lo", "hi")]})
        print(f"  {name} {a}\n    係數 {[round(x, 3) for x in w]}")
    today = nxt.isoformat()
    up = sorted([{"k": k, "name": EV[k][0], "d": x, "t": taipei(date.fromisoformat(x), EV[k][2]).strftime("%Y-%m-%d %H:%M")}
                 for k in EV for x in ev[k] if x >= today]
                + [{"k": "half", "name": "提早收盤", "d": x.isoformat(), "t": taipei(x, 13).strftime("%Y-%m-%d %H:%M")}
                   for x in (nxt + timedelta(i) for i in range(60)) if is_half(x)], key=lambda e: (e["d"], e["k"]))
    out = {"updated": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"), "asof": base, "gexAsof": max(gex), "next": {"d": today, "half": is_half(nxt)},
           "assets": rows, "events": up[:6], "miss": miss, "short": short}
    txt = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    for fn, t in (("range.json", txt), ("range.js", f"window.RANGE={txt};")):
        with open(os.path.join(DATA, fn), "w", encoding="utf-8") as f:
            f.write(t)
    print(f"[ok] {base} 收盤後估 {today}")
    notify(out)


def notify(o):
    """兩種情況才推：下一個交易日有事件（每個日期一次）、預估振幅升進近 5 年前 10%（退到第 80 百分位以下才重新計）。沒設 token 時只印出，也不動狀態檔。"""
    E, path = html.escape, os.path.join(DATA, "range_tg.json")
    try:
        with open(path, encoding="utf-8") as f:
            old = json.load(f)
    except (OSError, ValueError):
        old = {}
    was = old.get("hot")
    hot = {a["id"]: a["pct"] >= HI or bool((was or {}).get(a["id"]) and a["pct"] >= HI - 10) for a in o["assets"]}
    rise = [a for a in o["assets"] if was is not None and hot[a["id"]] and not was.get(a["id"])]
    day, nx = date.fromisoformat(o["next"]["d"]), o["next"]["d"]
    evs = [e for e in o["events"] if e["d"] == nx and e["k"] != "half"] if old.get("event") != nx else []
    new = {"hot": hot, "event": nx if evs else old.get("event")}
    lab = f"{day.month}/{day.day}（{'一二三四五六日'[day.weekday()]}）"
    when = lambda e: f"{int(e['t'][5:7])}/{int(e['t'][8:10])} {e['t'][11:]}"
    title = f"📅 {lab}{'、'.join(e['name'] for e in evs)}" if evs else f"🔔 {lab}預估振幅進入近 5 年前 10%"
    head = [f"{e['name']}：台北時間 {when(e)}" for e in evs]
    if o["next"]["half"]:
        head.append("美股提早收盤，振幅通常較小")
    head += [f"{a['name']} 預估振幅進入近 5 年前 10%。過去這種日子實際平均 {a['oos']['hot']:.2f}%，平常 {a['oos']['all']:.2f}%" for a in rise]
    mult = [f"{e['name']}日的振幅是沒有事件時的 " + "、".join(f"{a['name']} {a['mult'][e['k']]:.2f} 倍" for a in o["assets"]) for e in evs]
    foot = "只估走多大，不估方向。GOLD 用 GLD 美股時段推估，24 小時現貨會更大"
    u = {"spx": "點", "nq": "點", "gc": "美元"}
    cell = [(a["name"], f"{a['pred']:.1f}%", f"{a['pts'][0]:,.0f} {u[a['id']]}", f"{a['lo']:.1f}–{a['hi']:.1f}%", f"{a['mid']:.1f}%") for a in o["assets"]]
    msg = "\n".join([f"<b>{E(title)}</b>"] + [E(x) for x in head] + ["", "<b>當日最高減最低</b>"]
                    + [f"{n} <b>{p}</b>（約 {q}）　八成落在 {r}　近 5 年中位 {v}" for n, p, q, r, v in cell] + [""] + [E(x) for x in mult] + [foot])
    rich = (f"<h3>{E(title)}</h3>" + (f"<blockquote>{'<br>'.join(E(x) for x in head)}</blockquote>" if head else "")
            + "<table bordered compact><caption>當日最高減最低</caption><tr><th>標的</th><th align=\"right\">預估</th><th align=\"right\">約</th><th align=\"right\">八成落在</th><th align=\"right\">近 5 年中位</th></tr>"
            + "".join(f"<tr><td>{E(n)}</td><td align=\"right\"><b>{p}</b></td><td align=\"right\">{q}</td><td align=\"right\">{r}</td><td align=\"right\">{v}</td></tr>" for n, p, q, r, v in cell)
            + "</table>" + "".join(f"<p>{E(x)}</p>" for x in mult) + f"<p>{foot}</p>")
    tok, chat = B._token(), os.environ.get("TG_CHAT_ID")
    if not (tok and chat):
        print("[tg] 未設定 token／TG_CHAT_ID，" + (f"預定推播內容：\n{msg}" if evs or rise else "今天沒有要推的"))
        return
    if evs or rise:
        try:
            print("[tg] 已推播（Rich）", B._send_rich(tok, chat, rich))
        except Exception as e:
            print("[tg] Rich 推播失敗，改文字版：", str(e)[:160])
            try:
                print("[tg] 已推播", B._send(tok, chat, msg))
            except Exception as e2:
                print("[tg] 推播失敗，下次重試：", str(e2)[:160])
                return
    else:
        print("[tg] 無事件，不推播")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(new, f, ensure_ascii=False)


if __name__ == "__main__":
    for left in (2, 1, 0):
        try:
            main()
            break
        except Exception as e:
            if left:   # 各來源更新時間不同步，等一下再抓
                print(f"  [warn] {str(e)[:160]}，3 分鐘後重試")
                time.sleep(180)
                continue
            tok, chat = B._token(), os.environ.get("TG_CHAT_ID")
            if tok and chat:
                B._send(tok, chat, html.escape(f"⚠️ 振幅預估執行失敗：{str(e)[:300]}"))
            raise
