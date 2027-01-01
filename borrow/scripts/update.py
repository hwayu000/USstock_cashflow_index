# -*- coding: utf-8 -*-
"""借錢成本雷達：抓資料 → 算指數與回測 → 寫 data/data.js、data.json、history.js。
信用債 ETF 的相對落後幅度取 5 年百分位，衡量低評等借錢變貴的程度。
環境變數（選填）：FRED_API_KEY（ICE 利差觀察卡；沒有就改抓 FRED 公開 CSV）、TG_BOT_TOKEN 或 TG_ENV_FILE、TG_CHAT_ID、DASHBOARD_URL、DAILY=1
"""
import csv, html, io, re, json, math, os, statistics as stats, sys, time, urllib.request, urllib.parse, urllib.error
from datetime import datetime, timedelta, timezone
sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(ROOT), "scripts"))
import hizone, yh  # noqa: E402
DATA_DIR = os.path.join(ROOT, "data")
CACHE = os.path.join(DATA_DIR, "cache")
STATE = os.path.join(DATA_DIR, "state.json")
UA = {"User-Agent": "Mozilla/5.0 (borrow-cost-radar)"}
API_UA = {"User-Agent": "dashboard-bot/1.0"}
BTN_TEXT = "開借錢成本雷達"

# ── 事先宣告的參數（看回測結果前定下，之後不為好看改）──
LB = 21                  # 變化回看 21 個交易日（約一個月）
PCT_WINDOW = 1260        # 5 年百分位
PCT_MIN = 252
HORIZON = 21             # 回測：之後 21 日 SPX 最大回撤
BINS = [(0, 40, "低"), (40, 60, "中"), (60, 75, "偏高"), (75, 101, "高")]
DIVERGE_UP = 2.0         # 股漲債不跟：QQQ 單日 ≥ +2%
REPRICE_BP = 25          # 短端重估：2 年期 21 日上升 ≥ 25bp 且多於 10 年期
SETTLE_BIG = 1000        # 集中結算：單日附息債結算 ≥ 1000 億美元
CCC_STABLE = 12.15       # CCC 及以下 OAS 在 2026-10-01 的水準，跌回以下代表這波擴大的利差已收回
STALE_DAYS = 5


def get(url, tries=3, timeout=40):
    last = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=API_UA if "stlouisfed.org" in url else UA), timeout=timeout) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:
            last = e
            time.sleep(2 * (i + 1))
    raise last


# Yahoo 缺 2012-11-01 這筆配息（發行商 iShares 官方配息表），除息日前的還原收盤要補乘
DIV_FIX = {"HYG": ("2012-11-01", 0.5105), "LQD": ("2012-11-01", 0.3784)}


def yahoo_adj(sym):
    """還原權息收盤（含配息，信用 ETF 必須用總報酬）；只取已收盤的日子。"""
    rows = [r for r in yh.closed(yh.daily(sym)) if r["a"] is not None]
    if sym in DIV_FIX:
        day, div = DIV_FIX[sym]
        k = next(i for i, r in enumerate(rows) if r["d"] >= day)
        before = rows[k - 1]["a"] / rows[k - 1]["c"], rows[k]["a"] / rows[k]["c"]
        if abs(before[0] / before[1] - 1) < div / rows[k - 1]["c"] / 2:   # 來源日後補上就不再重複調整
            for r in rows[:k]:
                r["a"] *= 1 - div / rows[k - 1]["c"]
    return {r["d"]: r["a"] for r in rows}


TSY = "https://home.treasury.gov"
TSY_BASE = {"daily_treasury_yield_curve": "par-yield-curve-rates",
            "daily_treasury_real_yield_curve": "par-real-yield-curve-rates"}
_TSY_MAN, _TSY_TXT = None, {}


def tsy_csv(kind, year):
    """財政部 2026-12 改版後，殖利率改放 daily-treasury-rate-archives（2024 起逐年一檔、更早為多年合併檔），
    檔名由 /api/rates/manifest.json 列出；取涵蓋該年份且跨度最窄的檔，只回傳該年的列。"""
    global _TSY_MAN
    if _TSY_MAN is None:
        _TSY_MAN = [a["path"] for a in json.loads(get(TSY + "/api/rates/manifest.json"))["artifacts"]]
    pre = "/resource-center/data-chart-center/interest-rates/daily-treasury-rate-archives/" + TSY_BASE[kind] + "-"
    best = None
    for p in _TSY_MAN:
        if p.startswith(pre) and p.endswith(".csv"):
            span = p[len(pre):-4].split("-")
            if all(s.isdigit() for s in span) and int(span[0]) <= year <= int(span[-1]):
                w = int(span[-1]) - int(span[0])
                if best is None or w < best[0]:
                    best = (w, p)
    if best is None:
        now = datetime.now(timezone.utc)
        if year == now.year and now.month == 1 and now.day <= 10:
            return ""   # 元旦後首個交易日公布前，新年度檔案還沒建立
        raise RuntimeError(f"財政部 manifest 沒有 {kind} {year} 的檔案")
    url = TSY + best[1]
    if url not in _TSY_TXT:
        _TSY_TXT[url] = get(url)
    lines = _TSY_TXT[url].splitlines()
    rows = [ln for ln in lines[1:] if ln[6:10] == str(year)]
    if not rows and year < datetime.now(timezone.utc).year:
        raise RuntimeError(f"財政部 {kind} {year} 沒有資料（{url}）")
    return "\n".join([lines[0]] + rows) + "\n"


def treasury(kind, year):
    """財政部每日殖利率（名目 par yield 或實際殖利率），過去年度快取。"""
    os.makedirs(CACHE, exist_ok=True)
    fp = os.path.join(CACHE, f"{kind}_{year}.csv")
    this_year = datetime.now(timezone.utc).year
    if year < this_year and os.path.exists(fp):
        txt = open(fp, encoding="utf-8").read()
    else:
        txt = tsy_csv(kind, year)
        if year < this_year:
            open(fp, "w", encoding="utf-8").write(txt)
    out = {}
    for row in csv.DictReader(io.StringIO(txt)):
        m, d, y = row["Date"].split("/")
        out[f"{y}-{m}-{d}"] = row
    return out


def tsy_series(kind, col, y0):
    s = {}
    for y in range(y0, datetime.now(timezone.utc).year + 1):
        for d, row in treasury(kind, y).items():
            v = row.get(col)
            if v not in (None, "", "N/A"):
                s[d] = float(v)
    return s


TAS_URL = "https://home.treasury.gov/system/files/221/Tentative-Auction-Schedule.xml"
SETTLE_MONTHS = 3         # 結算日曆：本月起 3 個月（財政部暫定時程涵蓋約半年，附息債與短券都有）


def _yes(v):
    return str(v or "").strip().upper() in ("Y", "YES", "TRUE")


def _sec_key(typ, term, reopen, tips, frn):
    """同類標售的配對鍵。短券不分增發（TreasuryDirect 短券的原始年期欄位不可靠），附息債用原始年期＋是否增發。"""
    typ = typ.strip().lower()
    if typ == "bill":
        return (typ, term.strip().lower(), False, False, False)
    return (typ, term.strip().lower(), bool(reopen), bool(tips), bool(frn))


def _orig_term(term):
    """增發券在排入當下只有剩餘年期（9-Year 11-Month），進位回原始年期（10-Year）。"""
    m = re.match(r"(\d+)-Year(?: (\d+)-Month)?$", term.strip())
    if m and m.group(2):
        return f"{int(m.group(1)) + 1}-Year"
    m = re.match(r"(\d+)-Month$", term.strip())
    if m and int(m.group(1)) >= 6:
        return "1-Year"
    return term


def _td_key(x):
    bill = x["securityType"] == "Bill"
    term = x["securityTerm"] if bill else (x.get("originalSecurityTerm") or _orig_term(x["securityTerm"]))
    return _sec_key(x["securityType"], term, _yes(x.get("reopening")), _yes(x.get("inflationProtected")), _yes(x.get("floatingRate")))


def _sec_name(key):
    typ, term, reopen, tips, frn = key
    t = (term.replace("-year", " 年").replace("-month", " 個月").replace("-week", " 週").replace("-day", " 天")).strip()
    if typ == "bill":
        return f"{t}短券"
    name = "抗通膨債" if tips else "浮動利率債" if frn else {"note": "中期公債", "bond": "長期公債"}.get(typ, typ)
    return f"{t}{name}" + ("（增發）" if reopen else "")


def settlements():
    """未來結算日（億美元，附息債與短券分開）。三層來源：
    1. TreasuryDirect 已公告金額 → 實際值
    2. TreasuryDirect 已排入但未公告金額 → 以同類標售上一次的金額估算（標「估」）
    3. 財政部暫定標售時程（尚未排入 TreasuryDirect）→ 同樣估算
    財政部公告金額後，下一次排程自動換成實際值。"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    now = datetime.now(timezone.utc)
    y, m = divmod(now.month - 1 + SETTLE_MONTHS, 12)
    until = (datetime(now.year + y, m + 1, 1) - timedelta(days=1)).strftime("%Y-%m-%d")   # 第 3 個月月底
    hist = json.loads(get("https://www.treasurydirect.gov/TA_WS/securities/auctioned?days=150&format=json"))
    upc = json.loads(get("https://www.treasurydirect.gov/TA_WS/securities/upcoming?format=json"))
    # 估算基準：每個配對鍵最近一次已公告金額；找不到時退一步忽略「是否增發」
    last, last_loose = {}, {}
    for x in sorted(hist + upc, key=lambda x: x["issueDate"]):
        if x.get("offeringAmount") and not _yes(x.get("cashManagementBillCMB")):
            k = _td_key(x)
            last[k] = float(x["offeringAmount"]) / 1e8
            last_loose[k[:2] + k[3:]] = last[k]

    seen, items = set(), []          # items: (結算日, 配對鍵, 金額, 狀態 actual/est/none)
    for x in hist + upc:
        d = x["issueDate"][:10]
        if not (today <= d <= until):
            continue
        k = _td_key(x)
        cmb = _yes(x.get("cashManagementBillCMB"))
        sid = (x["cusip"], d) if cmb else (d, k)
        if sid in seen:
            continue
        if x.get("offeringAmount"):
            items.append((d, k, float(x["offeringAmount"]) / 1e8, "actual", cmb))
        else:
            est = None if cmb else last.get(k, last_loose.get(k[:2] + k[3:]))
            items.append((d, k, est, "est" if est else "none", cmb))
        seen.add(sid)
        if not cmb:
            seen.add((d, k))
    try:
        import xml.etree.ElementTree as ET
        root = ET.fromstring(get(TAS_URL))
        for e in root.iter("AuctionCalendarDate"):
            g = lambda t: (e.findtext(t) or "").strip()
            d = g("SettlementDate")
            if not g("SecurityType") or not (today <= d <= until):
                continue
            k = _sec_key(g("SecurityType"), g("SecurityTermWeekYear"), _yes(g("ReOpeningIndicator")), _yes(g("TIPS")), _yes(g("FloatingRate")))
            if (d, k) in seen:
                continue
            seen.add((d, k))
            est = last.get(k, last_loose.get(k[:2] + k[3:]))
            items.append((d, k, est, "est" if est else "none", False))
    except Exception as e:
        print("  [err] 財政部暫定標售時程:", e)

    by = {}
    for d, k, amt, st, cmb in items:
        b = by.setdefault(d, {"d": d, "coupon": 0.0, "bill": 0.0, "coupon_est": 0.0, "bill_est": 0.0, "items": []})
        kind = "bill" if k[0] == "bill" else "coupon"
        name = ("現金管理短券" if cmb else _sec_name(k))
        if st == "actual":
            b[kind] += amt
            b["items"].append(f"{name} {amt:,.0f}")
        elif st == "est":
            b[kind + "_est"] += amt
            b["items"].append(f"{name} 約 {amt:,.0f}")
        else:
            b["items"].append(f"{name} 待公告")
    for b in by.values():
        for f in ("coupon", "bill", "coupon_est", "bill_est"):
            b[f] = round(b[f], 1)
    return sorted(by.values(), key=lambda b: b["d"])


def fred_api(sid, key, start="2023-01-01"):
    url = ("https://api.stlouisfed.org/fred/series/observations?" +
           urllib.parse.urlencode({"series_id": sid, "api_key": key, "file_type": "json", "observation_start": start}))
    j = json.loads(get(url, tries=2, timeout=30))
    return [[o["date"], float(o["value"])] for o in j["observations"] if o["value"] not in (".", "")]


def fred_csv(sid, start="2023-01-01"):
    """公開 CSV，不需金鑰。"""
    rows = csv.reader(io.StringIO(get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd={start}", tries=2, timeout=40)))
    out = [[r[0], float(r[1])] for r in rows if len(r) > 1 and r[0][:2] == "20" and r[1] not in (".", "")]
    if not out:
        raise RuntimeError(f"{sid} 沒有資料")
    return out


# ── 計算 ──────────────────────────────────────
def pct_rank(hist, v):
    return 100.0 * sum(1 for x in hist if x < v) / len(hist)


def rolling_pct(vals):
    """vals: [(d, v or None)] → 同長度百分位（只用當日以前 5 年）。"""
    out, buf = [], []
    for d, v in vals:
        if v is None:
            out.append(None)
            continue
        buf.append(v)
        h = buf[-PCT_WINDOW:]
        out.append(pct_rank(h[:-1], v) if len(h) > PCT_MIN else None)
    return out


def auc(scores, labels):
    pairs = [(s, l) for s, l in zip(scores, labels) if s is not None and l is not None]
    pos = [s for s, l in pairs if l]
    neg = [s for s, l in pairs if not l]
    if not pos or not neg:
        return None
    allv = sorted(pairs, key=lambda p: p[0])
    rank, i = {}, 0
    ranks = [0.0] * len(allv)
    while i < len(allv):
        j = i
        while j + 1 < len(allv) and allv[j + 1][0] == allv[i][0]:
            j += 1
        for k in range(i, j + 1):
            ranks[k] = (i + j) / 2 + 1
        i = j + 1
    rp = sum(r for r, (s, l) in zip(ranks, allv) if l)
    return round((rp - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg)), 3)


def band_of(v):
    return next(k for k, b in enumerate(BINS) if b[0] <= v < b[1]) if v is not None else None


RISE_PTS, RISE_DAYS = 20, 10   # 事先宣告：10 個交易日內指數上升 ≥ 20 點＝快速走高
CRASH_DD = -10                 # 大跌事件：之後 21 日 SPX 最大回撤 ≤ −10%


def trend_stats(rows, bt_rows):
    """走勢：與 N 日前比較、連續上升／待在高區天數、快速走高的歷史結果、歷次大跌前的指數水準。"""
    sc = [r for r in rows if r["score"] is not None]
    v = [r["score"] for r in sc]
    chg = {n: round(v[-1] - v[-1 - n], 1) for n in (5, 10, 21) if len(v) > n}
    up = 0
    for k in range(len(v) - 1, 0, -1):
        if v[k] > v[k - 1]:
            up += 1
        else:
            break
    hi = 0
    for x in reversed(v):
        if x >= 75:
            hi += 1
        else:
            break
    low21 = min(v[-22:])
    # 快速走高（事先宣告的定義）之後 21 日的結果
    idx = {r["d"]: i for i, r in enumerate(sc)}
    def rising(r):
        i = idx[r["d"]]
        return i >= RISE_DAYS and r["score"] - sc[i - RISE_DAYS]["score"] >= RISE_PTS
    def stat(rs):
        return {"n": len(rs), "d5": round(100 * sum(r["fdd"] <= -5 for r in rs) / len(rs), 1) if rs else None,
                "d10": round(100 * sum(r["fdd"] <= CRASH_DD for r in rs) / len(rs), 1) if rs else None}
    cond = {"rise": stat([r for r in bt_rows if rising(r)]),
            "high": stat([r for r in bt_rows if r["score"] >= 75]),
            "highRise": stat([r for r in bt_rows if r["score"] >= 75 and rising(r)])}
    # 每日樣本彼此重疊（相鄰日看的是幾乎同一段 21 日），實際獨立的行情段數遠少於天數：相隔 > 60 交易日才算新的一段
    pos = {r["d"]: i for i, r in enumerate(bt_rows)}
    hit = [pos[r["d"]] for r in bt_rows if r["score"] >= 75 and r["fdd"] <= CRASH_DD]
    cond["high"]["eps"] = sum(1 for k, i in enumerate(hit) if k == 0 or i - hit[k - 1] > 60)
    cond["high"]["share"] = round(100 * cond["high"]["n"] / len(bt_rows), 1)   # 全期有多少比例的日子在高區
    # 歷次大跌：連續觸發的日子算同一次，取第一天（訊號日），間隔 ≥ 21 日才算新事件
    ev, last = [], None
    for i, r in enumerate(bt_rows):
        if r["fdd"] <= CRASH_DD:
            if last is None or i - last > HORIZON:
                ev.append({"d": r["d"], "score": round(r["score"], 1), "dd": round(r["fdd"], 1)})
            last = i
    s_ev = sorted(e["score"] for e in ev)
    crash = {"n": len(ev), "events": ev,
             "median": round(stats.median(s_ev), 1) if s_ev else None,
             "ge75": sum(x >= 75 for x in s_ev), "ge60": sum(x >= 60 for x in s_ev), "lt40": sum(x < 40 for x in s_ev)}
    return {"chg": chg, "up": up, "upFrom": round(v[-1 - up], 1), "daysHigh": hi, "low21": round(low21, 1), "riseDef": [RISE_PTS, RISE_DAYS],
            "rising": bool(len(v) > RISE_DAYS and v[-1] - v[-1 - RISE_DAYS] >= RISE_PTS), "cond": cond, "crash": crash}


def main():
    errs, sources = [], []
    P = {}
    for sym in ("HYG", "IEF", "LQD", "QQQ", "^GSPC"):
        P[sym] = yahoo_adj(sym)
    sources.append({"name": "信用債與公債 ETF（HYG、LQD、IEF）", "src": "Yahoo Finance 還原收盤", "asof": max(P["HYG"])})
    y0 = 2006
    n2 = tsy_series("daily_treasury_yield_curve", "2 Yr", y0)
    n10 = tsy_series("daily_treasury_yield_curve", "10 Yr", y0)
    r10 = tsy_series("daily_treasury_real_yield_curve", "10 YR", y0)
    sources.append({"name": "美債殖利率（2 年、10 年、10 年實際）", "src": "美國財政部每日殖利率", "asof": max(n2)})

    dates = sorted(set(P["HYG"]) & set(P["IEF"]) & set(P["LQD"]) & set(P["^GSPC"]))
    rows = []
    for d in dates:
        rows.append({"d": d, "hi": math.log(P["HYG"][d] / P["IEF"][d]), "hl": math.log(P["HYG"][d] / P["LQD"][d]),
                     "spx": P["^GSPC"][d], "qqq": P["QQQ"].get(d), "y2": n2.get(d), "y10": n10.get(d), "r10": r10.get(d)})
    # 殖利率缺值往前補（假日錯開）
    last = {}
    for r in rows:
        for k in ("y2", "y10", "r10"):
            if r[k] is None:
                r[k] = last.get(k)
            else:
                last[k] = r[k]
    for i, r in enumerate(rows):
        p = rows[i - LB] if i >= LB else None
        r["A"] = -(r["hi"] - p["hi"]) * 100 if p else None          # 高收益相對公債 21 日落後幅度（%）
        r["C"] = -(r["hl"] - p["hl"]) * 100 if p else None          # 高收益相對投資級
        r["B"] = (r["y2"] - p["y2"]) * 100 if p and r["y2"] is not None and p["y2"] is not None else None  # 2 年期 21 日變化 bp
        r["b10"] = (r["y10"] - p["y10"]) * 100 if p and r["y10"] is not None and p["y10"] is not None else None
        r["bei"] = (r["y10"] - r["r10"]) if r["y10"] is not None and r["r10"] is not None else None
        r["dbei"] = (r["bei"] - p["bei"]) * 100 if p and r["bei"] is not None and p.get("bei") is not None else None
    for k in ("A", "B", "C"):
        for r, v in zip(rows, rolling_pct([(r["d"], r[k]) for r in rows])):
            r[k + "p"] = v
    for r in rows:
        # 事先宣告為三成分；回測 2 年期上升為反向（AUC<0.5），看過結果後移出指數，只留觀察卡（頁面標＊）
        r["score3"] = (r["Ap"] + r["Bp"] + r["Cp"]) / 3 if None not in (r["Ap"], r["Bp"], r["Cp"]) else None
        r["score"] = (r["Ap"] + r["Cp"]) / 2 if None not in (r["Ap"], r["Cp"]) else None
    # 未來 21 日 SPX 最大回撤
    for i, r in enumerate(rows):
        fut = [x["spx"] for x in rows[i + 1:i + 1 + HORIZON]]
        r["fdd"] = (min(fut) / r["spx"] - 1) * 100 if len(fut) == HORIZON else None

    # 回測
    bt_rows = [r for r in rows if r["score"] is not None and r["fdd"] is not None]
    periods = [("全期", bt_rows), ("2008–2015", [r for r in bt_rows if r["d"] < "2016"]), ("2016 起", [r for r in bt_rows if r["d"] >= "2016"])]
    per = []
    for name, rs in periods:
        a = {}
        for k in ("score", "score3", "Ap", "Bp", "Cp"):
            a[k] = [auc([r[k] for r in rs], [r["fdd"] <= -5 for r in rs]), auc([r[k] for r in rs], [r["fdd"] <= -10 for r in rs])]
        per.append({"name": name, "n": len(rs), "from": rs[0]["d"] if rs else None, "auc": a})
    cal_bins = []
    for lo, hi, nm in BINS:
        rs = [r for r in bt_rows if lo <= r["score"] < hi]
        cal_bins.append({"name": nm, "lo": lo, "hi": hi, "n": len(rs), "share": round(100 * len(rs) / len(bt_rows), 1),
                         "d5": round(100 * sum(r["fdd"] <= -5 for r in rs) / len(rs), 1) if rs else None,
                         "d10": round(100 * sum(r["fdd"] <= -10 for r in rs) / len(rs), 1) if rs else None})
    base = {"d5": round(100 * sum(r["fdd"] <= -5 for r in bt_rows) / len(bt_rows), 1),
            "d10": round(100 * sum(r["fdd"] <= -10 for r in bt_rows) / len(bt_rows), 1)}

    # 股漲債不跟：只當觀察，附回測
    div_ev, div_recent = [], []
    for i in range(1, len(rows)):
        r, p = rows[i], rows[i - 1]
        if r["qqq"] and p["qqq"] and (r["qqq"] / p["qqq"] - 1) * 100 >= DIVERGE_UP:
            lag = r["hi"] - p["hi"] <= 0
            if r["fdd"] is not None:
                div_ev.append((lag, r["fdd"]))
            if i >= len(rows) - 5:
                div_recent.append({"d": r["d"], "qqq": round((r["qqq"] / p["qqq"] - 1) * 100, 2),
                                   "credit": round((r["hi"] - p["hi"]) * 100, 2), "lag": lag})
    def ev_stat(flag):
        x = [f for c, f in div_ev if c == flag]
        return {"n": len(x), "d5": round(100 * sum(f <= -5 for f in x) / len(x), 1) if x else None}
    diverge = {"recent": div_recent, "lag": ev_stat(True), "join": ev_stat(False)}

    # 結算日曆
    try:
        settle = settlements()
        sources.append({"name": "國債結算日曆", "src": "TreasuryDirect 標售結果與公告", "asof": datetime.now(timezone.utc).strftime("%Y-%m-%d")})
    except Exception as e:
        settle = []
        errs.append(f"TreasuryDirect: {str(e)[:80]}")

    # ICE 利差：FRED 授權只給近 3 年，不夠算 5 年百分位，因此不進指數
    ice, key = None, os.environ.get("FRED_API_KEY", "").strip()
    for how, fn in ((("API", lambda i: fred_api(i, key)),) if key else ()) + (("CSV", fred_csv),):
        try:
            ice = {"hy": fn("BAMLH0A0HYM2"), "ccc": fn("BAMLH0A3HYC"), "ig": fn("BAMLC0A0CM")}
            sources.append({"name": "ICE BofA 信用利差（HY、CCC、IG）", "src": "FRED（近 3 年）", "asof": ice["hy"][-1][0]})
            break
        except Exception as e:
            errs.append(f"FRED {how}: {(str(e).replace(key, '***') if key else str(e))[:80]}")
    if not ice:  # 抓不到：沿用上次存檔的真實資料與日期（超過 STALE_DAYS 才會被判停更）；連存檔都沒有才標 2000-01-01
        try:
            with open(os.path.join(DATA_DIR, "data.json"), encoding="utf-8") as f:
                old_ice = json.load(f).get("ice")
            if old_ice and old_ice.get("hy"):
                ice = old_ice
                errs.append("ICE 本次抓取失敗，沿用上次資料")
                sources.append({"name": "ICE BofA 信用利差（HY、CCC、IG）", "src": "FRED（近 3 年，沿用上次）", "asof": ice["hy"][-1][0]})
        except Exception:
            pass
    if not ice:
        sources.append({"name": "ICE BofA 信用利差（HY、CCC、IG）", "src": "FRED（近 3 年）", "asof": "2000-01-01"})   # 抓不到且無存檔：列為停更，不靜默消失

    L = rows[-1]
    stale = [s["name"] for s in sources if (datetime.now(timezone.utc) - datetime.strptime(s["asof"], "%Y-%m-%d").replace(tzinfo=timezone.utc)).days > STALE_DAYS]
    prev = next((r for r in reversed(rows[:-1]) if r["score"] is not None), None)
    tail = rows[-130:]
    sig = {
        "score": round(L["score"], 1), "scorePrev": round(prev["score"], 1) if prev else None, "band": band_of(L["score"]),
        "A": round(L["Ap"], 1), "C": round(L["Cp"], 1), "B": round(L["Bp"], 1) if L["Bp"] is not None else None,
        "Araw": round(L["A"], 2), "Craw": round(L["C"], 2),
        "y2": L["y2"], "y10": L["y10"], "d2": L["B"], "d10": L["b10"], "bei": round(L["bei"], 2) if L["bei"] is not None else None,
        "dbei": L["dbei"], "r10": L["r10"],
        "aS": [[r["d"], round(r["Ap"], 1)] for r in tail if r["Ap"] is not None],
        "cS": [[r["d"], round(r["Cp"], 1)] for r in tail if r["Cp"] is not None],
        "scoreS": [[r["d"], round(r["score"], 1)] for r in tail if r["score"] is not None],
        "y2S": [[r["d"], r["y2"]] for r in tail if r["y2"] is not None], "y10S": [[r["d"], r["y10"]] for r in tail if r["y10"] is not None],
    }
    # 利率重估判讀（短端升得比長端多 → 加息預期重估；長端升得多 → 期限溢價或供給）
    if sig["d2"] is not None and sig["d10"] is not None:
        if sig["d2"] >= REPRICE_BP and sig["d2"] > sig["d10"]:
            sig["rate"] = "短端領漲：加息預期重估"
        elif sig["d10"] >= REPRICE_BP and sig["d10"] > sig["d2"]:
            sig["rate"] = "長端領漲：期限溢價或供給"
        elif max(sig["d2"], sig["d10"]) <= -REPRICE_BP:
            sig["rate"] = "利率回落"
        elif max(sig["d2"], sig["d10"]) < 0:
            sig["rate"] = "利率下降"
        elif min(sig["d2"], sig["d10"]) > 0:
            sig["rate"] = "利率上升"
        else:
            sig["rate"] = "長短端分歧"
    amount = lambda s: s["coupon"] or s["coupon_est"] or 0
    nxt_big = next((s for s in settle if amount(s) >= SETTLE_BIG), None)   # 還沒公告金額的用估計值
    days_to = (datetime.strptime(nxt_big["d"], "%Y-%m-%d") - datetime.now(timezone.utc).replace(tzinfo=None)).days + 1 if nxt_big else None
    sc = f"{L['score']:.0f}（{BINS[band_of(L['score'])][2]}）"

    def alert(id_, name, rule, on, now, kind="bad"):
        return {"id": id_, "name": name, "rule": rule, "on": bool(on), "now": now, "kind": kind}
    alerts = [
        alert("hi", "指數進入高區", "借錢成本指數 ≥ 75", L["score"] >= 75, sc),
        alert("mid", "指數偏高", "借錢成本指數 ≥ 60", L["score"] >= 60, sc),
        alert("reprice", "短端加息重估", f"2 年期 21 日上升 ≥ {REPRICE_BP}bp 且多於 10 年期",
              sig["d2"] is not None and sig["d2"] >= REPRICE_BP and sig["d2"] > (sig["d10"] or 0),
              f"2 年 {sig['d2']:+.0f}bp、10 年 {sig['d10']:+.0f}bp" if sig["d2"] is not None else "無資料"),
        alert("settle", "集中結算日將到", f"7 日內有單日附息債結算 ≥ {SETTLE_BIG:,} 億美元",
              days_to is not None and days_to <= 7, f"{nxt_big['d']} 附息債{'' if nxt_big['coupon'] else '約'} {amount(nxt_big):,.0f} 億" if nxt_big else "已公告範圍內沒有"),
    ]
    if ice:
        ccc = ice["ccc"][-1][1]
        alerts.append(alert("ccc", "CCC 利差回到 10/1 水準", f"ICE CCC 及以下 OAS < {CCC_STABLE}%", ccc < CCC_STABLE, f"{ccc:.2f}%", "good"))

    trend = trend_stats(rows, bt_rows)
    hz = hizone.summary([(r["d"], r["score"], r["spx"]) for r in rows], since=bt_rows[0]["d"])

    out = {
        "trend": trend, "hz": hz,
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"), "asof": L["d"], "sig": sig, "alerts": alerts,
        "settle": settle, "diverge": diverge, "ice": {k: v[-130:] for k, v in ice.items()} if ice else None,
        "cal": {"bins": cal_bins, "base": base, "periods": per, "horizon": HORIZON}, "bins": BINS,
        "params": {"LB": LB, "REPRICE_BP": REPRICE_BP, "SETTLE_BIG": SETTLE_BIG, "CCC_STABLE": CCC_STABLE, "DIVERGE_UP": DIVERGE_UP},
        "sources": sources, "stale": stale, "errs": errs,
    }
    with open(os.path.join(DATA_DIR, "data.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(DATA_DIR, "data.js"), "w", encoding="utf-8") as f:
        f.write("window.BORROW=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";")
    hist = {"score": [[r["d"], round(r["score"], 1)] for r in rows if r["score"] is not None],   # 與回測同起點，前端分區走勢圖才能和校準表一致
            "spx": [[r["d"], round(r["spx"], 2)] for r in rows if r["score"] is not None]}
    with open(os.path.join(DATA_DIR, "history.js"), "w", encoding="utf-8") as f:
        f.write("window.BORROW_HIST=" + json.dumps(hist, ensure_ascii=False, separators=(",", ":")) + ";")
    print(f"[ok] {L['d']} 借錢成本指數 {L['score']:.1f}｜高收益/公債 {L['Ap']:.0f}　高收益/投資級 {L['Cp']:.0f}｜2 年 {sig['d2']:+.0f}bp 10 年 {sig['d10']:+.0f}bp｜{sig.get('rate')}")
    for p in per:
        print("   AUC", p["name"], p["n"], p["auc"])
    for s in settle[:6]:
        print(f"   結算 {s['d']} 附息 {s['coupon']:,.0f} 短券 {s['bill']:,.0f}")
    for e in errs:
        print("  [err]", e)
    return out


# ── Telegram 推播（格式與錢荒、共識崩塌兩則一致）──
LV = {"red": "🔴", "yellow": "🟡", "green": "🟢", "gray": "⚪"}


def _token():
    tok = os.environ.get("TG_BOT_TOKEN")
    path = os.environ.get("TG_ENV_FILE")
    if not tok and path and os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for line in f:
                k, _, v = line.strip().partition("=")
                if k == "TELEGRAM_BOT_TOKEN":
                    tok = v.strip().strip('"').strip("'")
    return tok


def _send(token, chat, text):
    body = {"chat_id": chat, "text": text, "disable_web_page_preview": "true", "parse_mode": "HTML"}
    if _kb():
        body["reply_markup"] = json.dumps(_kb())
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/sendMessage", data=urllib.parse.urlencode(body).encode())
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status



def _kb():
    """訊息底部的標準內嵌按鈕（所有 Telegram 版本都會顯示；Rich 內建的 tg-button 部分裝置不顯示）。"""
    url = os.environ.get("DASHBOARD_URL")
    return {"inline_keyboard": [[{"text": BTN_TEXT, "url": url}]]} if url else None


def _send_rich(token, chat, rich_html):
    rich_html = re.sub(r"<tg-button-row>.*?</tg-button-row>", "", rich_html)
    payload = {"chat_id": chat, "rich_message": {"html": rich_html}}
    if _kb():
        payload["reply_markup"] = _kb()
    body = json.dumps(payload, ensure_ascii=False).encode()
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/sendRichMessage", data=body,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode("utf-8", "replace")[:200])


def emoji_gauge(score, n=12):
    def c(k):
        x = (k + .5) * 100 / n
        return "🟩" if x < 40 else "🟨" if x < 60 else "🟧" if x < 75 else "🟥"
    cells = [c(k) for k in range(n)]
    cells[min(n - 1, max(0, int(score / 100 * n)))] = "📍"
    return "".join(cells)


def zdot(p):
    """四區色點，與儀表板分區一致：<40 綠、40–60 黃、60–75 橘、≥75 紅。"""
    return "🔴" if p >= 75 else "🟠" if p >= 60 else "🟡" if p >= 40 else "🟢"


def znum(p):
    """Rich 訊息不能改字色：高區數字加螢光底（<mark>），其餘粗體。"""
    return f"<mark>{p:.0f}</mark>" if p >= 75 else f"<b>{p:.0f}</b>"


def pbar(p, n=20):
    on = round(max(0, min(100, p)) / 100 * n)
    cells = ["█" if k < on else "░" for k in range(n)]
    cut = round(.75 * n)
    return "".join(cells[:cut]) + "┃" + "".join(cells[cut:])


def layers(out):
    """三層判讀，與頁面 #layers 同一套規則。管道層讀錢荒分頁的 SOFR − IORB。"""
    s = out["sig"]
    try:
        with open(os.path.join(os.path.dirname(ROOT), "data", "data.json"), encoding="utf-8") as f:
            G = json.load(f)
        sp = next(i for i in G["indicators"] if i["id"] == "spread")
        ph = G["live"]["phase"]   # 階段只看錢荒頁的狀態機，不另外用單日利差判一次
        pipe = ({"crunch": "red", "refill": "yellow"}.get(ph, "green"), f"SOFR − IORB {sp['value']:+.1f} bp",
                {"normal": "沒有錢荒", "crunch": "錢荒期", "refill": "補水期", "recover": "修復期"}[ph])
    except Exception:
        pipe = ("gray", "錢荒資料未載入", "—")
    rr = s.get("rate") or "—"
    price = ("red" if rr.startswith("短端") else "yellow" if rr.startswith("長端") else "green",
             f"2 年 {s['d2']:+.0f}bp、10 年 {s['d10']:+.0f}bp（21 日）" if s.get("d2") is not None else "無資料",
             rr.split("：")[0])
    b = s["band"]
    clv = "red" if b >= 3 else "yellow" if b >= 2 else "green"
    credit = (clv, f"指數 {s['score']:.0f}", {"red": "貴在低評等", "yellow": "低評等轉貴", "green": "信用平穩"}[clv])
    return [("管道層", pipe), ("價格層", price), ("信用層", credit)]


def _sg(x):
    """帶號整數；四捨五入為 0 時不帶號（避免 −0）。"""
    r = round(x)
    return f"{r:+d}" if r else "0"


def trend_lines(out):
    """走勢與歷史統計的文字（推播文字版、Rich 版、圖卡說明共用）。"""
    t, s = out.get("trend"), out["sig"]
    if not t:
        return [], []
    c, cr, base = t["chg"], t["crash"], out["cal"]["base"]
    g = lambda n: c.get(n, c.get(str(n)))
    now = [f"與 5 個交易日前比 {_sg(g(5))}、10 個交易日前 {_sg(g(10))}、21 個交易日前 {_sg(g(21))} 點"]
    if t["up"] >= 2:
        now.append(f"連續上升 {t['up']} 天，從 {t['upFrom']:.0f} 升到 {s['score']:.0f}（+{s['score'] - t['upFrom']:.0f} 點）")
    if t["daysHigh"]:
        now.append(f"已在高區（≥75）第 {t['daysHigh']} 天")
    hi, ri = t["cond"]["high"], t["cond"]["rise"]
    hist = [f"指數 ≥75 時，21 日內 SPX 跌超過 10% 的比例 {hi['d10']:.1f}%，約為全期平均 {base['d10']:.1f}% 的 {hi['d10'] / base['d10']:.1f} 倍"
            + (f"（命中集中在 {hi['eps']} 段行情，樣本有限）" if hi.get("eps") else ""),
            f"單看快速走高（{t['riseDef'][1]} 個交易日內升 ≥{t['riseDef'][0]} 點）為 {ri['d10']:.1f}%，與平均相近，本身不構成訊號",
            f"2008 年以來 {cr['n']} 次跌超過 10%，起跌前指數中位數 {cr['median']:.0f}；{cr['ge75']} 次在高區"
            + (f"（平常約 {hi['share']:.0f}% 的日子在高區）" if hi.get("share") is not None else "")
            + f"、{cr['lt40']} 次低於 40，沒有固定的崩盤門檻"]
    return now, hist


def card_spec(out):
    s, t = out["sig"], out.get("trend") or {}
    L3 = layers(out)
    qs = {"管道層": "錢夠不夠", "價格層": "是不是加息預期", "信用層": "貴在誰身上"}
    spec = {"title": "借錢成本雷達", "date": f"{out['asof'].replace('-', '/')} 收盤", "score": s["score"], "band": s["band"],
            "bandName": BINS[s["band"]][2], "prev": s.get("scorePrev"),
            "layers": [(lv, f"0{i + 1}", n, qs[n], w, v) for i, (n, (lv, v, w)) in enumerate(L3)],
            "bars": [("高收益落後公債", f"HYG÷IEF 21 日 {-s['Araw']:+.2f}%", s["A"]),
                     ("高收益落後投資級", f"HYG÷LQD 21 日 {-s['Craw']:+.2f}%", s["C"])],
            "alerts": [(a["kind"], a["name"], a["now"]) for a in out["alerts"]
                       if a["on"] and not (a["id"] == "mid" and s["band"] >= 3)],  # 已在高區就不重複列「偏高」
            "foot": f"更新 {out['updated']}"}
    if t:
        c = t["chg"]
        g = lambda n: c.get(n, c.get(str(n)))
        col = lambda x: "#e30613" if round(x) > 0 else "#00875a" if round(x) < 0 else "#0f1114"
        spec["trend"] = [("vs 5 交易日前", f"{_sg(g(5))}", "點", col(g(5))), ("vs 10 交易日前", f"{_sg(g(10))}", "點", col(g(10))),
                         ("連續上升", f"{t['up']}", f"天（自 {t['upFrom']:.0f}）", "#0f1114"),
                         ("高區天數", f"{t['daysHigh']}", "天（≥75）", "#e30613" if t["daysHigh"] else "#0f1114")]
        spec["trendLine"] = f"近 21 個交易日低點 {t['low21']:.0f}，與 21 個交易日前比 {_sg(g(21))} 點"
        _, hist = trend_lines(out)
        spec["note"] = "<strong>歷史上怎麼看</strong><br>" + "<br>".join("・" + html.escape(x) for x in hist)
    if out.get("ice") and not any(a["id"] == "ccc" and a["on"] for a in out["alerts"]):   # 已觸發時上面已列，不重複
        ccc = out["ice"]["ccc"][-1][1]
        spec["alerts"].append(("good" if ccc < CCC_STABLE else "bad", f"CCC 利差（10/1 為 {CCC_STABLE}%）", f"{ccc:.2f}%"))
    return spec


def _send_photo(token, chat, png, caption):
    """sendPhoto（multipart），caption 用 HTML，下方掛 inline 按鈕。"""
    bd = "----tgcard" + os.urandom(8).hex()
    parts = []
    fields = {"chat_id": str(chat), "caption": caption, "parse_mode": "HTML"}
    if _kb():
        fields["reply_markup"] = json.dumps(_kb(), ensure_ascii=False)
    for k, v in fields.items():
        parts.append(f'--{bd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    with open(png, "rb") as f:
        img = f.read()
    parts.append(f'--{bd}\r\nContent-Disposition: form-data; name="photo"; filename="card.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
                 + img + b"\r\n")
    parts.append(f"--{bd}--\r\n".encode())
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/sendPhoto", data=b"".join(parts),
                                 headers={"Content-Type": f"multipart/form-data; boundary={bd}"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode("utf-8", "replace")[:200])


def make_card(out, png):
    sys.path.insert(0, os.path.join(os.path.dirname(ROOT), "scripts"))
    import tgcard
    return tgcard.render(tgcard.card(card_spec(out)), png)


def notify(out):
    """DAILY=1：每天推日報。未設：只在區間、警示或資料停更變化時推。沒設 token 時只印出，不送出。"""
    try:
        with open(STATE, encoding="utf-8") as f:
            old = json.load(f)
    except Exception:
        old = {}
    s, E = out["sig"], html.escape
    new = {"band": s["band"], "stale": out["stale"], **{a["id"]: a["on"] for a in out["alerts"]}}
    with open(STATE, "w", encoding="utf-8") as f:
        json.dump(new, f, ensure_ascii=False)

    # 從較低區間第一次升進「高」區：另推一則醒目警報（不受 DAILY 影響）
    if old.get("band") is not None and s["band"] is not None and old["band"] < 3 and s["band"] == 3:
        _tok, _chat = _token(), os.environ.get("TG_CHAT_ID")
        _cb = (out["cal"].get("bins") or [None] * 4)[3] if out.get("cal") else None
        _al = [f"🚨 <b>借錢成本指數首次進入「高」區</b>",
               f"{out['bins'][old['band']][2]} → <b>高</b>：{s['score']:.0f}／100（門檻 75）"]
        if _cb and _cb.get("d10") is not None:
            _al.append(f"歷史上進入高區後 21 日內 SPX 跌超過 10% 的比例 {_cb['d10']:.1f}%（全期平均 {out['cal']['base']['d10']:.1f}%）")
        _hn, _hh = hizone.lines(out.get("hz"))
        _al += [html.escape(x) for x in _hn] + (["", "<b>歷史上進入高區之後</b>"] + ["・" + html.escape(x) for x in _hh] if _hh else [])
        if _tok and _chat:
            try:
                print("[tg] 已推高區警報", _send(_tok, _chat, "\n".join(_al)))
            except Exception as e:
                print("[tg] 高區警報失敗：", str(e)[:160])
        else:
            print("[tg] 預定高區警報：\n" + "\n".join(_al))
    bn = BINS[s["band"]][2]
    changed, bells = False, []
    if old.get("band") is not None and old["band"] != s["band"]:
        changed = True
        bells.append(f"🔔 區間變化：{BINS[old['band']][2]} → <b>{bn}</b>")
    flips = [a for a in out["alerts"] if a["id"] in old and old[a["id"]] != a["on"]]
    if flips or sorted(old.get("stale", [])) != sorted(out["stale"]):
        changed = True
    cb, base = out["cal"]["bins"][s["band"]], out["cal"]["base"]
    dlt = f"（前一日 {s['scorePrev']:.0f}）" if s.get("scorePrev") is not None else ""
    L3 = layers(out)
    on = [a for a in out["alerts"] if a["on"]]
    url = os.environ.get("DASHBOARD_URL")
    comps = [("高收益落後公債", s["A"], f"HYG÷IEF 21 日 {-s['Araw']:+.2f}%"),
             ("高收益落後投資級", s["C"], f"HYG÷LQD 21 日 {-s['Craw']:+.2f}%")]
    dot = zdot

    # 文字版（Rich 失敗時的備援）
    t = [f"<b>借錢成本指數 {s['score']:.0f}／100（{bn}）</b>{dlt}"] + bells
    t += ["", emoji_gauge(s["score"]), E("0 低 ─ 40 中 ─ 60 偏高（警示）─ 75 高（危險）─ 100")]
    if cb.get("d10") is not None:
        t.append(f"歷史上在「{bn}」區，21 日內 SPX 跌超過 10% 的比例 {cb['d10']:.1f}%（全期平均 {base['d10']:.1f}%）")
    tn, th = trend_lines(out)
    if tn:
        t += ["", "<b>走勢</b>"] + [E(x) for x in tn] + ["", "<b>歷史上怎麼看</b>"] + ["・" + E(x) for x in th]
    _tn2, _th2 = hizone.lines(out.get("hz")) if s["band"] == 3 else ([], [])
    if _th2:
        t += ["", "<b>高區之後</b>"] + [E(x) for x in _tn2] + ["・" + E(x) for x in _th2]
    t += ["", "<b>三層判讀</b>"] + [f"{LV[lv]} {n}｜{E(w)}　{E(v)}" for n, (lv, v, w) in L3]
    t += ["", "<b>成分</b>（5 年百分位，┃ 為 75 警戒線）"]
    for n, p, ex in comps:
        t += [f"{dot(p)} {n} <b>{p:.0f}</b>", f"<code>{pbar(p)}</code>", E(ex), ""]
    if flips:
        t += ["<b>變化</b>"] + [f"{'🔴' if a['on'] else '⚪'} {E(a['name'])}{'觸發' if a['on'] else '解除'}：{E(a['now'])}" for a in flips] + [""]
    t += ["<b>觸發中</b>" if on else "觸發中：無"] + [f"• {E(a['name'])}：{E(a['now'])}" for a in on]
    if out["stale"]:
        t += ["", f"⚠️ 資料停更：{E('、'.join(out['stale']))}"]
    if url:
        t += ["", E(url)]
    msg = "\n".join(t)

    # Rich Message 版
    sc = s["score"]
    nxt = next(((b, n) for b, n in ((40, "中"), (60, "偏高（警示）"), (75, "高（危險）")) if sc < b), None)
    gap = f"距「{nxt[1]}」線 {nxt[0]} 還差 <b>{nxt[0] - sc:.0f}</b>" if nxt else "已在最高區間"
    h = [f"<h3>{zdot(sc)} 借錢成本指數 {sc:.0f}／100</h3><p><mark>{bn}</mark>　{E(s.get('rate') or '')}{dlt}</p>"]
    if bells:
        h.append("<blockquote>" + "<br>".join(bells) + "</blockquote>")
    h.append("<table bordered compact><tr><th>低</th><th>中</th><th>偏高</th><th>高</th></tr><tr>"
             + "".join(f"<td align=\"center\">{zdot(sc) + ' ' + znum(sc) if lo <= sc < hi or (hi == 100 and sc >= lo) else f'{lo}–{hi}'}</td>"
                       for lo, hi in ((0, 40), (40, 60), (60, 75), (75, 100)))
             + f"</tr></table><p>{gap}</p>")
    if tn:
        h.append("<h4>走勢</h4><ul>" + "".join(f"<li>{E(x)}</li>" for x in tn) + "</ul>"
                 "<details><summary>歷史上怎麼看</summary><ul>" + "".join(f"<li>{E(x)}</li>" for x in th) + "</ul></details>")
    _hn, _hh = hizone.lines(out.get("hz")) if s["band"] == 3 else ([], [])
    if _hn or _hh:
        h.append("<h4>高區之後</h4>" + ("<ul>" + "".join(f"<li>{E(x)}</li>" for x in _hn) + "</ul>" if _hn else "")
                 + "<details open><summary>歷史上進入高區之後</summary><ul>" + "".join(f"<li>{E(x)}</li>" for x in _hh) + "</ul></details>")
    h.append("<table bordered compact><caption>三層判讀（先排除管道，再看價格，最後定位信用）</caption>"
             + "".join(f"<tr><td>{LV[lv]} {n}</td><td><b>{E(w)}</b></td><td>{E(v)}</td></tr>" for n, (lv, v, w) in L3) + "</table>")
    h.append("<table bordered compact><caption>成分（5 年百分位，┃ 為 75 警戒線）</caption>"
             "<tr><th>成分</th><th align=\"right\">百分位</th><th>依據</th></tr>"
             + "".join(f"<tr><td>{dot(p)} {n}</td><td align=\"right\">{znum(p)}</td><td>{E(ex)}</td></tr>"
                       f"<tr><td colspan=\"3\"><code>{pbar(p)}</code></td></tr>" for n, p, ex in comps) + "</table>")
    if cb.get("d10") is not None:
        h.append(f"<details><summary>歷史對照：「{bn}」區</summary><p>21 日內 SPX 跌超過 10% 的比例 <b>{cb['d10']:.1f}%</b>、"
                 f"超過 5% 為 <b>{cb['d5']:.1f}%</b><br>全期平均 {base['d10']:.1f}%／{base['d5']:.1f}%</p>"
                 "<p><sub>區分力集中在「高」區；「偏高」區與全期平均相近</sub></p></details>")
    if flips:
        h.append("<h4>變化</h4><ul>" + "".join(
            f"<li>{'🔴' if a['on'] else '⚪'} {E(a['name'])}{'觸發' if a['on'] else '解除'}：{E(a['now'])}</li>" for a in flips) + "</ul>")
    h.append("<h4>觸發中</h4><ul>" + "".join(f"<li>{E(a['name'])}：{E(a['now'])}</li>" for a in on) + "</ul>"
             if on else "<p>觸發中：無</p>")
    if out["stale"]:
        h.append(f"<blockquote>⚠️ 資料停更：{E('、'.join(out['stale']))}</blockquote>")
    if url:
        h.append(f'<tg-button-row><tg-button type="url" style="primary" url="{E(url)}">開借錢成本雷達</tg-button></tg-button-row>')
    rich = "".join(h)

    cap = [f"<b>借錢成本指數 {s['score']:.0f}／100（{bn}）</b>{dlt}"] + bells + [E(x) for x in tn]
    cap += ["", "觸發中：" + "、".join(E(a["name"]) for a in on) if on else "觸發中：無"]
    caption = "\n".join(cap)[:1000]
    if os.environ.get("CARD_OUT"):  # 本機預覽圖卡
        print("[card]", make_card(out, os.environ["CARD_OUT"]))
    if not (os.environ.get("DAILY") or changed):
        print("[tg] 無變化，不推播")
        return
    tok, chat = _token(), os.environ.get("TG_CHAT_ID")
    if not (tok and chat):
        print("[tg] 未設定 token／TG_CHAT_ID，預定推播內容：\n" + msg + "\n\n[rich]\n" + rich)
        return
    if os.environ.get("TG_CARD") == "1":  # 預設送 Rich 訊息；TG_CARD=1 才改送圖卡
        try:
            png = make_card(out, os.path.join(DATA_DIR, "card.png"))
            print("[tg] 已推播（圖卡）", _send_photo(tok, chat, png, caption))
            return
        except Exception as e:
            print("[tg] 圖卡推播失敗，改 Rich：", str(e)[:160])
    try:
        print("[tg] 已推播（Rich）", _send_rich(tok, chat, rich))
        return
    except Exception as e:
        print("[tg] Rich 推播失敗，改舊版：", str(e)[:160])
    print("[tg] 已推播", _send(tok, chat, msg))


if __name__ == "__main__":
    try:
        notify(main())
    except Exception as e:
        tok, chat = _token(), os.environ.get("TG_CHAT_ID")
        if tok and chat:
            body = urllib.parse.urlencode({"chat_id": chat, "text": f"⚠️ 借錢成本雷達執行失敗：{str(e)[:300]}"}).encode()
            urllib.request.urlopen(urllib.request.Request(f"https://api.telegram.org/bot{tok}/sendMessage", data=body), timeout=30)
        raise
