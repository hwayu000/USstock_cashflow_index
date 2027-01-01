# -*- coding: utf-8 -*-
"""黃金錢荒儀表板：抓資料 → 套門檻 → 寫 data/data.json → 狀態變化推 Telegram。
只用標準庫，本機與 GitHub Actions 皆可直接跑：  py scripts/update.py
環境變數（選填）：TG_BOT_TOKEN 或 TG_ENV_FILE、TG_CHAT_ID、DASHBOARD_URL、DAILY=1（每天固定推日報）、FORCE_DIGEST=1
"""
import csv, html, io, json, os, re, sys, time, urllib.error, urllib.request, urllib.parse
from datetime import datetime, timedelta, timezone

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gld_levels, history, yh  # noqa: E402
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "data.json")
STATE = os.path.join(ROOT, "data", "state.json")
UA = {"User-Agent": "Mozilla/5.0 (gold-liquidity-dashboard)"}
API_UA = {"User-Agent": "dashboard-bot/1.0"}
BTN_TEXT = "開黃金錢荒儀表板"
_ago = lambda n: (datetime.now(timezone.utc) - timedelta(days=n)).strftime("%Y-%m-%d")
START = _ago(420)
LONG = {"DFII10": _ago(900)}   # 殘差模型要 250 日估計期，加上圖上 90 日
PHASES = ["平常期", "錢荒期", "補水期", "修復期"]
DD_2020, DD_2008 = -11.8, -29.7   # 期金收盤對歷史最高收盤：2020-03-18、2008-11-12 當次最深回撤
REG_DAYS = 250
# 財政部季度融資公告假設的季末現金餘額（十億美元，sb0675）；依資料日取下一個季末，每季公告後加一列
TGA_ASSUME = [("2026-12-31", "年底", 850), ("2027-03-31", "3 月底", 1000)]


def get(url, tries=3, deadline=60):
    """每次請求有「總時限」：urllib 的 timeout 只管單次讀取，遇到對方極慢地吐資料（tarpit）會無限拖住。"""
    for i in range(tries):
        try:
            t0 = time.time()
            with urllib.request.urlopen(urllib.request.Request(url, headers=API_UA if "stlouisfed.org" in url else UA), timeout=min(20, deadline)) as r:
                buf = []
                while True:
                    chunk = r.read(65536)
                    if not chunk:
                        break
                    buf.append(chunk)
                    if time.time() - t0 > deadline:
                        raise TimeoutError(f"超過總時限 {deadline}s")
                return b"".join(buf).decode("utf-8")
        except Exception as e:
            if i == tries - 1:
                raise
            time.sleep(3 * (i + 1))


FRED_DOWN = False  # 斷路器：本輪 FRED 失敗一次就不再嘗試，直接走備援


def _fred_api(sid, key):
    """官方 API（api.stlouisfed.org，需免費 key）。錯誤訊息不得帶出 key。"""
    url = ("https://api.stlouisfed.org/fred/series/observations?"
           + urllib.parse.urlencode({"series_id": sid, "api_key": key, "file_type": "json", "observation_start": LONG.get(sid, START)}))
    try:
        js = json.loads(get(url, tries=2, deadline=25))
    except Exception as e:
        raise ConnectionError(f"FRED API：{type(e).__name__} {str(e).replace(key, '***')[:120]}") from None
    out = []
    for o in js.get("observations", []):
        try:
            out.append([o["date"], float(o["value"])])
        except (KeyError, ValueError):
            pass  # 假日的 "." 空值
    if not out:
        raise ValueError("FRED API 回傳空資料")
    return out


def fred(sid):
    global FRED_DOWN
    if FRED_DOWN:
        raise ConnectionError("FRED 本輪已判定不可用")
    key = os.environ.get("FRED_API_KEY", "").strip()
    if key:
        try:
            return _fred_api(sid, key)
        except Exception as e:
            print(f"  [warn] {sid} {e}，改試公開 CSV")
    try:
        txt = get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd={LONG.get(sid, START)}", tries=2, deadline=25)
    except Exception:
        FRED_DOWN = True
        raise
    out = []
    for row in csv.reader(io.StringIO(txt)):
        if len(row) < 2 or row[0][:2] != "20":
            continue
        try:
            out.append([row[0], float(row[1])])
        except ValueError:
            pass  # 假日的 "." 空值
    return out


# ── 備援來源：FRED 失敗時改抓原始發布單位，單位換成與 FRED 相同 ──
NYF = "https://markets.newyorkfed.org/api"
_NY = {}


def _nyrate(path):
    if path not in _NY:
        end = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        _NY[path] = json.loads(get(f"{NYF}/rates/{path}/search.json?startDate={START}&endDate={end}"))["refRates"]
    return _NY[path]


def _nyrp(kind):  # 逆回購（Reverse Repo）／常備回購 SRF（Repo）每日承作額，十億美元
    if "rp" not in _NY:
        end = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        _NY["rp"] = json.loads(get(f"{NYF}/rp/results/search.json?startDate={START}&endDate={end}"))["repo"]["operations"]
    tot = {}
    for o in _NY["rp"]:
        if o["operationType"] != kind:
            continue
        amt = sum(x.get("amtAccepted", 0) for x in o.get("details", []) if x.get("securityType") == "Treasury")  # 同 FRED：只計公債擔保
        tot[o["operationDate"]] = tot.get(o["operationDate"], 0) + amt / 1e9
    return [[d, round(v, 3)] for d, v in sorted(tot.items())]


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


def _tips10():
    out = []
    for y in range(int(LONG["DFII10"][:4]), datetime.now(timezone.utc).year + 1):
        txt = tsy_csv("daily_treasury_real_yield_curve", y)
        for row in csv.DictReader(io.StringIO(txt)):
            m, d, yy = row["Date"].split("/")
            if row.get("10 YR"):
                out.append([f"{yy}-{m}-{d}", float(row["10 YR"])])
    return sorted(x for x in out if x[0] >= LONG["DFII10"])


ALT = {
    "SOFR": lambda: [[r["effectiveDate"], r["percentRate"]] for r in _nyrate("secured/sofr")][::-1],
    "SOFR99": lambda: [[r["effectiveDate"], r["percentPercentile99"]] for r in _nyrate("secured/sofr")][::-1],
    "DFEDTARU": lambda: [[r["effectiveDate"], r["targetRateTo"]] for r in _nyrate("unsecured/effr")][::-1],
    # IORB = 目標區間上限 − 10bp（2021/6 起的技術調整）
    "IORB": lambda: [[r["effectiveDate"], round(r["targetRateTo"] - 0.10, 2)] for r in _nyrate("unsecured/effr")][::-1],
    "RRPONTSYD": lambda: _nyrp("Reverse Repo"),
    "RPONTSYD": lambda: _nyrp("Repo"),
    "DFII10": _tips10,
}
CACHE = os.path.join(ROOT, "data", "cache.json")
LABEL = {"SOFR": "SOFR", "SOFR99": "SOFR 尾部", "IORB": "IORB", "DFEDTARU": "目標利率", "RRPONTSYD": "逆回購", "WRESBAL": "銀行準備金", "WTREGEN": "TGA 週資料",
         "DFII10": "實際利率", "RPONTSYD": "SRF", "SOMA": "聯儲持有證券", "GC=F": "黃金期貨", "DXY": "美元指數", "GLD": "GLD", "GLDOPT": "GLD 期權鏈", "TGA": "TGA", "COT": "COMEX 持倉"}
WEEKLY = {"WRESBAL", "WTREGEN"}


def series(sid, errs, cache, used):
    """FRED → 原始發布單位 → 上次成功的快取。三層都失敗才回空。"""
    for name, fn in (("FRED", lambda: fred(sid)), ("備援", ALT.get(sid))):
        if not fn:
            continue
        try:
            rows = sorted(fn())
            if rows:
                cache[sid] = rows
                used[sid] = name
                return rows
        except Exception as e:
            errs.append(f"{sid} {name}: {str(e)[:80]}")
    if cache.get(sid):
        used[sid] = "快取"
        return cache[sid]
    used[sid] = "無"
    return []


def yahoo(sym, start):
    """日收盤；尚未收盤的當日不收。"""
    return [[r["d"], round(r["c"], 2)] for r in yh.closed(yh.daily(sym, start))]


def residuals(gld, dxy, tips):
    """GLD 日報酬 = a + b1 × 實際利率變動(bp) + b2 × 美元指數日報酬；係數只用前 250 日估，
    當日殘差除以估計期的殘差標準差。三個來源同一天都有資料才算。回傳 [日期, 標準差倍數, 實際報酬%, 模型報酬%]。"""
    g, x, t = dict(gld), dict(dxy), dict(tips)
    ds = sorted(set(g) & set(x) & set(t))
    R = [(b, (g[b] / g[a] - 1) * 100, (t[b] - t[a]) * 100, (x[b] / x[a] - 1) * 100) for a, b in zip(ds, ds[1:])]
    out = []
    for i in range(REG_DAYS, len(R)):
        w = R[i - REG_DAYS:i]
        my, m1, m2 = (sum(r[k] for r in w) / REG_DAYS for k in (1, 2, 3))
        a, b, c = sum((r[2] - m1) ** 2 for r in w), sum((r[3] - m2) ** 2 for r in w), sum((r[2] - m1) * (r[3] - m2) for r in w)
        p, q = sum((r[2] - m1) * (r[1] - my) for r in w), sum((r[3] - m2) * (r[1] - my) for r in w)
        det = a * b - c * c
        b1, b2 = (p * b - q * c) / det, (q * a - p * c) / det
        fit = lambda r: my + b1 * (r[2] - m1) + b2 * (r[3] - m2)
        sd = (sum((r[1] - fit(r)) ** 2 for r in w) / (REG_DAYS - 3)) ** .5
        out.append([R[i][0], round((R[i][1] - fit(R[i])) / sd, 2), round(R[i][1], 2), round(fit(R[i]), 2)])
    return out


def cot_gold():
    q = urllib.parse.urlencode({
        "cftc_contract_market_code": "088691",
        "$order": "report_date_as_yyyy_mm_dd DESC", "$limit": "261",
        "$select": "report_date_as_yyyy_mm_dd,open_interest_all,noncomm_positions_long_all,noncomm_positions_short_all"})
    rows = json.loads(get("https://publicreporting.cftc.gov/resource/6dca-aqww.json?" + q))
    out = []
    for r in reversed(rows):
        oi = float(r["open_interest_all"])
        net = float(r["noncomm_positions_long_all"]) - float(r["noncomm_positions_short_all"])
        out.append([r["report_date_as_yyyy_mm_dd"][:10], round(net / oi * 100, 1), int(oi)])
    return out


def tga_daily():
    q = "sort=-record_date&page%5Bsize%5D=400&fields=record_date,account_type,open_today_bal&filter=account_type:eq:Treasury%20General%20Account%20(TGA)%20Closing%20Balance"
    rows = json.loads(get("https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/dts/operating_cash_balance?" + q))["data"]
    return [[r["record_date"], round(float(r["open_today_bal"]) / 1000, 1)] for r in reversed(rows)]  # 十億美元；收盤餘額也放在這個欄位


def asof(series, d):
    """回傳 series 中日期 <= d 的最後一筆值"""
    v = None
    for dd, x in series:
        if dd > d:
            break
        v = x
    return v


def level(v, rules):
    """rules: [(條件函式, 'green'|'yellow'|'red', 說明)] 依序判斷"""
    for fn, lv, why in rules:
        if fn(v):
            return lv, why
    return "gray", "無資料"


def main():
    errs = []
    def safe(name, fn, *a):
        try:
            return fn(*a)
        except Exception as e:
            errs.append(f"{name}: {e}")
            return []

    cache = {}
    if os.path.exists(CACHE):
        with open(CACHE, encoding="utf-8") as f:
            cache = json.load(f)
    used = {}
    s = {k: series(k, errs, cache, used) for k in ["SOFR", "SOFR99", "IORB", "DFEDTARU", "RRPONTSYD", "WRESBAL", "WTREGEN", "DFII10", "RPONTSYD"]}
    with open(CACHE, "w", encoding="utf-8") as f:
        json.dump(cache, f, separators=(",", ":"))
    try:   # 階段與利差只有這一份；抓不到就沿用上次結果，並標為停更
        H = history.build(s["IORB"])
    except Exception as e:
        errs.append(f"歷次對照: {str(e)[:120]}")
        with open(history.OUT, encoding="utf-8") as f:
            H = json.load(f)
    live = H["live"]
    # 停更偵測：日資料超過 6 天、週資料超過 13 天沒有新值
    today = datetime.now(timezone.utc).date()
    stale = [k for k, v in s.items() if not v or
             (today - datetime.strptime(v[-1][0], "%Y-%m-%d").date()).days > (13 if k in WEEKLY else 6)]
    if (today - datetime.strptime(live["asof"], "%Y-%m-%d").date()).days > 6 and "SOFR" not in stale:
        stale.append("SOFR")
    if (today - datetime.strptime(H["soma"][-1][0], "%Y-%m-%d").date()).days > 13:
        stale.append("SOMA")
    gold = safe("GC=F", yahoo, "GC=F", "2005-01-01")
    dxy = safe("DXY", yahoo, "DX-Y.NYB", LONG["DFII10"])
    gld = safe("GLD", yahoo, "GLD", LONG["DFII10"])
    for k, v in (("GC=F", gold), ("DXY", dxy), ("GLD", gld)):
        if not v or (today - datetime.strptime(v[-1][0], "%Y-%m-%d").date()).days > 6:
            stale.append(k)
    try:
        gl_lv = gld_levels.fetch()
        cache["_gld"] = gl_lv
        with open(CACHE, "w", encoding="utf-8") as f:
            json.dump(cache, f, separators=(",", ":"))
    except Exception as e:
        errs.append(f"GLD 期權鏈: {str(e)[:80]}")
        gl_lv = cache.get("_gld") or {}
    if not gl_lv or (today - datetime.strptime(gl_lv["asof"], "%Y-%m-%d").date()).days > 6:
        stale.append("GLDOPT")
    cot = safe("COT", cot_gold)
    tga = safe("TGA_DTS", tga_daily)

    for k, v, n in (("TGA", tga, 8), ("COT", cot, 17)):
        if not v or (today - datetime.strptime(v[-1][0], "%Y-%m-%d").date()).days > n:
            stale.append(k)
    stale = [LABEL.get(k, k) for k in stale]

    ind = []  # 指標清單

    def last(x):
        return x[-1] if x else [None, None]

    # ── ① 回購壓力 ─────────────────────────────
    spread = [list(x) for x in H["spread"]]
    d, v = last(spread)
    lv, why = level(v, [(lambda x: x is None, "gray", "無資料"),
                        (lambda x: x <= 0, "green", "SOFR 不高於 IORB：銀行有閒錢，回購水管鬆"),
                        (lambda x: x <= 5, "yellow", "SOFR 高於 IORB 0–5bp：回購開始要搶錢"),
                        (lambda x: True, "red", "SOFR 高於 IORB 超過 5bp：回購缺錢")])
    year = [x for _, x in spread[-250:]]
    pct = None if v is None else round(100 * sum(x >= v for x in year) / len(year))
    ind.append(dict(id="spread", pct=pct, season=live.get("season", ""), th=[0, 5], group="repo", name="資金利差 SOFR − IORB", unit="bp", date=d, value=v, level=lv, why=why,
                    rule="≤0 綠｜0~5 黃｜>5 紅", src="紐約聯儲 SOFR、FRED IORB", series=spread[-90:]))

    tail = [[d, round((v - asof(s["DFEDTARU"], d)) * 100, 1)] for d, v in s["SOFR99"] if asof(s["DFEDTARU"], d) is not None]
    d, v = last(tail)
    lv, why = level(v, [(lambda x: x is None, "gray", "無資料"),
                        (lambda x: x < -5, "green", "尾部成交仍低於 SRF 天花板 5bp 以上"),
                        (lambda x: x <= 0, "yellow", "尾部成交逼近 SRF 天花板"),
                        (lambda x: True, "red", "第 99 百分位成交『高於』SRF 利率：有人寧可付更貴也不去聯儲窗口")])
    ind.append(dict(id="tail", th=[-5, 0], group="repo", name="尾部利率 SOFR99 − SRF", unit="bp", date=d, value=v, level=lv, why=why,
                    rule="<−5 綠｜−5~0 黃｜>0 紅", src="FRED SOFR99 / DFEDTARU（SRF＝目標區間上限）", series=tail[-90:]))

    d, v = last(s["RPONTSYD"])
    tail_red = ind[-1]["level"] == "red"
    if v is None:
        lv, why = "gray", "無資料"
    elif v >= 10:
        lv, why = "red", "常備回購（SRF）被大量使用：銀行間借不到錢"
    elif v >= .1:
        lv, why = "yellow", "SRF 出現使用量"
    elif tail_red:
        lv, why = "yellow", "幾乎沒有用量，但尾部利率已高於 SRF 利率：銀行寧可在市場付更貴也不用窗口"
    else:
        lv, why = "green", "SRF 無使用，且尾部未破天花板"
    ind.append(dict(id="srf", th=[0, 10], group="repo", name="SRF 常備回購用量", unit="十億美元", date=d, value=v, level=lv, why=why,
                    rule="<0.1 綠（尾部高於 SRF 時為黃）｜0.1~10 黃｜≥10 紅", src="FRED RPONTSYD", series=s["RPONTSYD"][-90:]))

    # ── ② 水管存量 ─────────────────────────────
    d, v = last(s["RRPONTSYD"])
    lv, why = level(v, [(lambda x: x is None, "gray", "無資料"),
                        (lambda x: x >= 2000, "green", "逆回購 ≥ 2 兆：閒錢緩衝充足"),
                        (lambda x: x >= 100, "yellow", "逆回購緩衝在消耗"),
                        (lambda x: True, "red", "逆回購 < 1000 億：緩衝墊已抽乾，衝擊會直接打到準備金")])
    ind.append(dict(id="rrp", th=[100, 2000], group="pipe", name="隔夜逆回購 ON RRP", unit="十億美元", date=d, value=v, level=lv, why=why,
                    rule="≥2000 綠｜100~2000 黃｜<100 紅", src="FRED RRPONTSYD", series=s["RRPONTSYD"][-90:]))

    res = [[d, round(v / 1e6, 3)] for d, v in s["WRESBAL"]]
    d, v = last(res)
    lv, why = level(v, [(lambda x: x is None, "gray", "無資料"),
                        (lambda x: x >= 3.5, "green", "準備金 ≥ 3.5 兆：充裕"),
                        (lambda x: x >= 3.0, "yellow", "準備金 3.0–3.5 兆：充足下緣"),
                        (lambda x: True, "red", "準備金 < 3 兆：進入稀缺區，回購利率易飆")])
    ind.append(dict(id="reserves", th=[3.0, 3.5], group="pipe", name="銀行準備金（週平均）", unit="兆美元", date=d, value=v, level=lv, why=why,
                    rule="≥3.5 綠｜3.0~3.5 黃｜<3.0 紅", src="FRED WRESBAL（週）", series=res[-60:]))

    d, v = last(tga)
    ye_label, ye = next(((n, x) for end, n, x in TGA_ASSUME if not d or d <= end), TGA_ASSUME[-1][1:])
    chg = None
    if tga:
        ref = asof(tga, (datetime.strptime(d, "%Y-%m-%d") - timedelta(days=28)).strftime("%Y-%m-%d"))
        chg = round(v - ref, 1) if ref is not None else None
    lv, why = level(chg, [(lambda x: x is None, "gray", "無資料"),
                          (lambda x: x <= 0, "green", "TGA 四週淨流出：財政部在『放水』回銀行體系"),
                          (lambda x: x <= 100, "yellow", "TGA 四週增加 ≤ 1000 億：輕微抽水"),
                          (lambda x: True, "red", "TGA 四週增加 > 1000 億：財政部在抽走準備金")])
    ind.append(dict(id="tga", sunit="十億美元（餘額）", th=[1000, 1050], group="pipe", name="財政部 TGA（四週變化）", unit="十億美元", date=d, value=chg, level=lv, why=why,
                    extra=f"餘額 {v * 10:,.0f} 億，財政部融資假設{ye_label} {ye * 10:,.0f} 億" if v else "", yearend=ye, yeLabel=ye_label,
                    rule="≤0 綠｜0~100 黃｜>100 紅", src="財政部 DTS 每日報表", series=tga[-90:]))

    soma = H["soma"]
    d, v = last(soma)
    rmp = round(v - soma[-5][1], 1) if len(soma) > 4 else None
    lv, why = level(rmp, [(lambda x: x is None, "gray", "無資料"),
                          (lambda x: x >= 20, "green", "聯儲四週淨買債 ≥ 200 億：在往銀行體系放錢"),
                          (lambda x: x > 2, "yellow", "聯儲有淨買債，規模不到 200 億"),
                          (lambda x: True, "red", "聯儲持有證券沒有增加：沒有放錢")])
    ind.append(dict(id="rmp", sunit="十億美元（持有量）", group="pipe", name="聯儲淨買債", unit="十億美元/4週", date=d, value=rmp, level=lv, why=why,
                    extra=f"聯儲持有證券 {v / 1000:,.2f} 兆美元" if v else "",
                    rule="≥20 綠｜2~20 黃｜≤2 紅", src="紐約聯儲 SOMA 持有總額（週）", series=soma))

    # ── ③ 黃金 ─────────────────────────────────
    d, v = last(s["DFII10"])
    lv, why = level(v, [(lambda x: x is None, "gray", "無資料"),
                        (lambda x: x <= 1.5, "green", "實際利率低：持有黃金機會成本低"),
                        (lambda x: x <= 2.5, "yellow", "實際利率中性"),
                        (lambda x: True, "red", "實際利率 > 2.5%：持金機會成本高")])
    ind.append(dict(id="tips", th=[1.5, 2.5], group="gold", name="10 年期實際利率 TIPS", unit="%", date=d, value=v, level=lv, why=why,
                    rule="≤1.5 綠｜1.5~2.5 黃｜>2.5 紅", src="FRED DFII10", series=s["DFII10"][-90:]))

    resid = residuals(gld, dxy, s["DFII10"]) if gld and dxy and s["DFII10"] else []
    d, v = (resid[-1][0], resid[-1][1]) if resid else (None, None)
    lv, why = level(v, [(lambda x: x is None, "gray", "無資料"),
                        (lambda x: x > -1, "green", "金價走勢在利率與美元可以解釋的範圍內"),
                        (lambda x: x > -2, "yellow", "比利率與美元推估的跌得多"),
                        (lambda x: True, "red", "遠比利率與美元推估的跌得多：有其他賣壓")])
    ind.append(dict(id="resid", th=[-2, -1], group="gold", name="金價異常跌幅", unit="倍標準差", date=d, value=v, level=lv, why=why,
                    extra=f"GLD 當日 {resid[-1][2]:+.1f}%，利率與美元推估 {resid[-1][3]:+.1f}%" if resid else "",
                    rule=">−1 綠｜−2~−1 黃｜≤−2 紅", src="Yahoo GLD、DX-Y.NYB；FRED DFII10",
                    series=[[r[0], r[1]] for r in resid[-90:]]))

    d, v = last(gold)
    ath = max(g for _, g in gold) if gold else None
    dd = round((v / ath - 1) * 100, 1) if gold else None
    lv, why = level(dd, [(lambda x: x is None, "gray", "無資料"),
                         (lambda x: x > DD_2020, "green", f"回撤小於 2020 年 3 月（{DD_2020}%）"),
                         (lambda x: x > DD_2008, "yellow", f"回撤介於 2020 年（{DD_2020}%）與 2008 年（{DD_2008}%）之間"),
                         (lambda x: True, "red", f"回撤超過 2008 年（{DD_2008}%）")])
    ind.append(dict(id="drawdown", sunit="美元（期金收盤）", group="gold", name="金價距高點回撤", unit="%", date=d, value=dd, level=lv, why=why,
                    extra=f"期金收盤 {v:,.0f}／歷史最高收盤 {ath:,.0f}" if gold else "",
                    rule=f">{DD_2020} 綠｜{DD_2008}~{DD_2020} 黃｜<{DD_2008} 紅", src="Yahoo GC=F（COMEX 期金連續合約）",
                    series=gold[-120:]))

    # GLD 期權關卡：最大痛點與 Gamma 翻轉位每天由期權鏈重算
    ks = [x for x in (gl_lv.get("pain"), gl_lv.get("flip")) if x]
    GLD_A, GLD_B = (min(ks), max(ks)) if len(ks) == 2 else (ks[0], ks[0]) if ks else (None, None)
    gname = lambda k: "最大痛點" if k == gl_lv.get("pain") else "Gamma 翻轉位"
    d, v = last(gld)
    if v is None or GLD_A is None:
        lv, why = "gray", "無資料"
    else:
        lv, why = level(v, [(lambda x: x >= GLD_B, "green", "最大痛點與 Gamma 翻轉位都已站上"),
                            (lambda x: x >= GLD_A, "yellow", f"已站上{gname(GLD_A)}，還沒站上{gname(GLD_B)}"),
                            (lambda x: True, "red", "最大痛點與 Gamma 翻轉位都還沒站上")])
    k_ = lambda x: f"{x:g}"
    ind.append(dict(id="gld", group="gold", name="GLD 期權關卡", unit="美元", date=d, value=v, level=lv, why=why,
                    th=[GLD_A, GLD_B], levels=gl_lv,
                    rule=f"≥{k_(GLD_B)} 綠｜{k_(GLD_A)}~{k_(GLD_B)} 黃｜<{k_(GLD_A)} 紅" if ks else "",
                    src="Yahoo GLD 收盤、Cboe GLD 期權鏈", series=gld[-120:]))

    d, v = (cot[-1][0], cot[-1][1]) if cot else (None, None)
    cp = round(100 * sum(c[1] <= v for c in cot) / len(cot)) if len(cot) >= 200 else None
    lv, why = level(cp, [(lambda x: x is None, "gray", "資料不足 5 年"),
                         (lambda x: x < 40, "green", "投機淨多在近 5 年偏低的位置：部位不擁擠"),
                         (lambda x: x < 75, "yellow", "投機淨多在近 5 年中段"),
                         (lambda x: True, "red", "投機淨多在近 5 年高位：部位擁擠")])
    srt = sorted(c[1] for c in cot)
    c40, c75 = (srt[int(len(srt) * .4)], srt[int(len(srt) * .75)]) if cp is not None else (40, 55)
    ind.append(dict(id="cot", th=[c40, c75], group="gold", name="COMEX 投機淨多 / 未平倉", unit="%", date=d, value=v, level=lv, why=why, pct=cp,
                    extra=f"近 5 年第 {cp} 百分位，未平倉 {cot[-1][2]:,} 口" if cp is not None else "",
                    rule=f"近 5 年百分位 <40 綠｜40~75 黃｜≥75 紅（目前約當 {c40:.0f}%、{c75:.0f}%）", src="CFTC 期貨持倉報告（週）", series=[[c[0], c[1]] for c in cot[-60:]]))

    # ── 量尺規格（頁面畫門檻量尺用；分區與上方判讀門檻一致）──
    G, Y_, R = "green", "yellow", "red"
    gz = None
    if ks and gld:   # 量尺範圍涵蓋現價與兩個關卡
        pts = [gld[-1][1], GLD_A, GLD_B]
        pad = max(5, (max(pts) - min(pts)) * .5)
        gz = [round(min(pts) - pad), round(max(pts) + pad)]
    GAUGE = {
        "spread":   dict(q="借隔夜美元，比放在聯儲貴多少？", min=-10, max=15, zones=[[-10, 0, G], [0, 5, Y_], [5, 15, R]]),
        "tail":     dict(q="最急著借錢的人，付的價格破天花板了嗎？", min=-20, max=15, zones=[[-20, -5, G], [-5, 0, Y_], [0, 15, R]]),
        "srf":      dict(q="有人去聯儲的緊急窗口借錢嗎？", min=0, max=20, zones=[[0, 0.5, G], [0.5, 10, Y_], [10, 20, R]]),
        "rrp":      dict(q="市場上的閒錢緩衝還剩多少？", min=1, max=3000, log=True, zones=[[1, 100, R], [100, 2000, Y_], [2000, 3000, G]], ticks=[[100, "1000億"], [2000, "2兆"]]),
        "reserves": dict(q="銀行的準備金夠不夠？", min=2.5, max=4.0, zones=[[2.5, 3.0, R], [3.0, 3.5, Y_], [3.5, 4.0, G]]),
        "tga":      dict(q="財政部在抽水還是放水？", min=-200, max=250, zones=[[-200, 0, G], [0, 100, Y_], [100, 250, R]]),
        "rmp":      dict(q="聯儲有沒有在淨買債放錢？", min=-10, max=50, zones=[[-10, 2, R], [2, 20, Y_], [20, 50, G]]),
        "tips":     dict(q="持有黃金的機會成本高不高？", min=0, max=3.5, zones=[[0, 1.5, G], [1.5, 2.5, Y_], [2.5, 3.5, R]]),
        "resid":    dict(q="金價今天的跌幅，利率和美元解釋得了嗎？", min=-5, max=3, zones=[[-5, -2, R], [-2, -1, Y_], [-1, 3, G]]),
        "drawdown": dict(q="金價從高點跌了多深？", min=-45, max=0, zones=[[-45, DD_2008, R], [DD_2008, DD_2020, Y_], [DD_2020, 0, G]],
                         ticks=[[DD_2008, "2008"], [DD_2020, "2020"]]),
        "gld":      gz and dict(q="黃金站上期權關卡了嗎？", min=gz[0], max=gz[1], ticks=[[x, f"{x:g}"] for x in sorted(set(ks))],
                                zones=[z for z in ([gz[0], GLD_A, R], [GLD_A, GLD_B, Y_], [GLD_B, gz[1], G]) if z[1] > z[0]]),
        "cot":      dict(q="投機多單擁不擁擠？", min=10, max=75, zones=[[10, c40, G], [c40, c75, Y_], [c75, 75, R]]),
    }
    for i in ind:
        i["gauge"] = GAUGE.get(i["id"])

    # ── 總結 ──────────────────────────────────
    stress = sum(1 for i in ind if i["group"] in ("repo", "pipe") and i["level"] == "red")
    by = {i["id"]: i for i in ind}
    val = lambda k: by[k]["value"]
    tga_chg, phase = val("tga"), live["no"]
    yi = lambda x: f"{(x or 0) * 10:+,.0f} 億"
    near5 = f"近 5 個一般交易日有 {live['hot5']} 天高於 5bp"
    alerts = [
        dict(id="crunch", kind="bad", name="進入錢荒", rule="5 個交易日內有 3 天 SOFR−IORB 高於 5bp（不算月初月底與年底）", on=phase == 1, now=near5),
        dict(id="crunch_up", kind="bad", name="錢荒加劇",
             rule="SOFR−IORB 超過 5bp，且尾部利率高於 SRF 利率（不算月初月底與年底）",
             on=bool(not live.get("season") and val("spread") is not None and val("spread") > 5 and val("tail") is not None and val("tail") > 0),
             now=f"利差 {val('spread'):+.1f}bp、尾部 {val('tail'):+.1f}bp" if val("spread") is not None and val("tail") is not None else "—"),
        dict(id="refill", kind="good", name="補水啟動", rule="錢荒期間聯儲四週淨買債 ≥ 200 億美元", on=phase == 2, now=f"四週 {yi(val('rmp'))}"),
        dict(id="tga", kind="good", name="財政部放款", rule="TGA 四週減少 ≥ 500 億美元", on=bool(tga_chg is not None and tga_chg <= -50), now=f"TGA 四週 {yi(tga_chg)}"),
        dict(id="crunch_end", kind="good", name="錢荒解除", rule=f"錢荒後 SOFR−IORB 連續 3 日 ≤ 0，持續 {live['recoverDays']} 個交易日",
             on=phase == 3, now=f"修復期第 {live['day']} 日" if phase == 3 else f"連續 ≤ 0 共 {live['cold']} 日"),
        dict(id="dump", kind="bad", name="黃金異常重挫", rule="GLD 單日跌幅比利率與美元推估的多 2 個標準差以上",
             on=bool(val("resid") is not None and val("resid") <= -2), now=f"{val('resid'):+.1f} 倍標準差" if val("resid") is not None else "—"),
    ]
    for aid, nm, k in (("gldpain", "GLD 站上最大痛點", gl_lv.get("pain")), ("gldflip", "GLD 站上 Gamma 翻轉位", gl_lv.get("flip"))):
        if k and val("gld") is not None:
            alerts.append(dict(id=aid, kind="good", name=nm, rule=f"GLD 收盤 ≥ {k:g}（{gl_lv['asof'][5:].replace('-', '/')} 期權鏈）", on=val("gld") >= k, now=f"GLD 收盤 {val('gld'):.2f}"))
    regime = PHASES[phase]
    step = lambda h, p, cur, goal, unit: dict(h=h, p=p, cur=cur, goal=goal, unit=unit)
    enter = step("進入錢荒" if phase == 0 else "再度錢荒", "5 日內有 3 天利差高於 5bp（不算月初月底與年底）", live["hot5"], 3, "天")
    ease = step("錢荒解除", "SOFR − IORB 連續 3 日 ≤ 0", live["cold"], 3, "天")
    nxt = [[enter], [step("補水啟動", "聯儲四週淨買債 ≥ 200 億美元", round(max(0, val("rmp") or 0) * 10), 200, "億"), ease], [ease],
           [step("回到平常", f"修復期滿 {live['recoverDays']} 個交易日", live["day"], live["recoverDays"], "日"), enter]][phase]
    out = dict(updated=datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"), regime=regime, phase=phase, live=live, next=nxt, stress=stress,
               alerts=alerts, indicators=ind, errors=errs, sources=used, stale=stale)
    os.makedirs(os.path.dirname(DATA), exist_ok=True)
    with open(DATA, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    with open(DATA[:-2], "w", encoding="utf-8") as f:  # data.js：本機 file:// 開啟用
        f.write("window.DASH=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";")
    print(f"[ok] {out['updated']} 階段={regime} 紅燈={stress} 警報觸發={[a['name'] for a in alerts if a['on']]} 錯誤={len(errs)}")
    for i in ind:
        print(f"  {i['level']:6} {i['name']}: {i['value']} {i['unit']}  ({i['date']})")
    for e in errs:
        print("  [err]", e)
    notify(out)


def _token():
    """TG_BOT_TOKEN 環境變數優先；否則讀 TG_ENV_FILE 指向的 .env（TELEGRAM_BOT_TOKEN=...）。token 不落地到專案內。"""
    tok = os.environ.get("TG_BOT_TOKEN")
    path = os.environ.get("TG_ENV_FILE")
    if not tok and path and os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            for line in f:
                k, _, v = line.strip().partition("=")
                if k == "TELEGRAM_BOT_TOKEN":
                    tok = v.strip().strip('"').strip("'")
    return tok


def _send(token, chat, text, html_mode=True):
    body = {"chat_id": chat, "text": text, "disable_web_page_preview": "true"}
    if html_mode:
        body["parse_mode"] = "HTML"
    if _kb():
        body["reply_markup"] = json.dumps(_kb())
    req = urllib.request.Request(f"https://api.telegram.org/bot{token}/sendMessage", data=urllib.parse.urlencode(body).encode())
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status


ZONE_EMOJI = {"green": "🟩", "yellow": "🟨", "orange": "🟧", "red": "🟥"}


def emoji_gauge(g, v, n=12):
    """依頁面量尺分區畫色塊，📍 標目前位置（超出量尺時貼邊）。"""
    if not g or v is None:
        return ""
    import math
    tr = (lambda x: math.log10(max(x, 1e-9))) if g.get("log") else (lambda x: x)
    lo, hi = tr(g["min"]), tr(g["max"])
    cells = []
    for k in range(n):
        c = lo + (k + .5) * (hi - lo) / n
        z = next((z[2] for z in g["zones"] if tr(z[0]) <= c <= tr(z[1])), "gray")
        cells.append(ZONE_EMOJI.get(z, "⬜"))
    cells[min(n - 1, max(0, int((tr(v) - lo) / (hi - lo) * n)))] = "📍"
    return "".join(cells)


def bar(p, n=20):
    """進度條（等寬字，放在 <code> 內）。"""
    on = round(max(0, min(1, p)) * n)
    return "▰" * on + "▱" * (n - on)


def phase_days(out):
    L = out["live"]
    return f"{L['since'].replace('-', '/')} 起，第 {L['day']} 個交易日"


def phase_track(out):
    """錢荒 → 補水 → 修復；平常時三格都空，這一次沒經過的階段標「未出現」。"""
    skip = out["phase"] == 3 and not out["live"].get("refilled")
    return " ─ ".join("➖ 補水期未出現" if k == 2 and skip else ("✅ " + n) if k < out["phase"] else (f"📍 <b>{n}</b>" if k == out["phase"] else "⚪ " + n) for k, n in enumerate(PHASES) if k)


def three(out):
    """三問：名稱、指標、狀態詞、數值、門檻（文字版與 Rich 版共用）。"""
    by = {i["id"]: i for i in out["indicators"]}
    sp, rm, gl = by["spread"], by["rmp"], by["gld"]
    n = lambda v, d, s="": "—" if v is None else f"{v:{s},.{d}f}"
    lv = gl.get("levels") or {}
    a, b = gl.get("th") or (None, None)
    word = {"red": "缺錢", "yellow": "偏緊", "green": "寬鬆"}.get(sp["level"], "—")
    if sp["level"] == "red" and sp.get("season"):  # 季節日不算錢荒，燈號與狀態字跟著降為黃
        word, sp = f"{sp['season']}跳升", {**sp, "level": "yellow"}
    return [("① 資金", sp, word, f"SOFR−IORB {n(sp['value'], 1, '+')} bp", "缺錢 >5 bp｜偏緊 0–5 bp｜寬鬆 ≤0 bp"),
            ("② 補水", rm, {"red": "沒有", "yellow": "少量", "green": "有"}.get(rm["level"], "—"), f"聯儲淨買債 {n(None if rm['value'] is None else rm['value'] * 10, 0, '+')} 億", "有 ≥200 億｜沒有 ≤20 億"),
            ("③ 金價", gl, {"red": "關卡下", "yellow": "站上一關", "green": "站上兩關"}.get(gl["level"], "—"), f"GLD {n(gl['value'], 2)}",
             f"最大痛點 {lv['pain']:g}、Gamma 翻轉位 {lv['flip']:g}" if lv.get("pain") and lv.get("flip") else "期權關卡無資料")]


def spread_note(i):
    """利差這個值在近一年有多少見；落在季節日就註明（卡片 app.js 用同一組欄位）。"""
    if i.get("pct") is None:
        return ""
    s = f"近一年 {i['pct']}% 的日子 ≥ {i['value']:+.1f} bp"
    return s + (f"｜{i['season']}季節性跳升，不計入錢荒" if i.get("season") else "")


def digest(out, old):
    """組每日訊息（HTML 模式，所有動態文字都跳脫）。"""
    E = html.escape
    dot = {"red": "🔴", "yellow": "🟡", "green": "🟢", "gray": "⚪"}

    changed_phase = old.get("phase") is not None and old["phase"] != out["phase"]
    head = f"<b>黃金錢荒｜{E(out['regime'])}</b>　{phase_days(out)}\n{phase_track(out)}"
    if changed_phase:
        head += f"\n🔔 階段變化：{PHASES[old['phase']]} → {E(out['regime'])}"
    lines = [head, f"資金面紅燈 {out['stress']} 項", ""]
    for n, i, w, v, ru in three(out):
        note = spread_note(i) if i["id"] == "spread" else ""
        lines += [f"{dot[i['level']]} {n}：<b>{w}</b>　{E(v)}", emoji_gauge(i.get("gauge"), i["value"])] + ([E(note)] if note else []) + [E(ru), ""]
    lines += ["<b>下一步</b>"]
    for s in out["next"]:
        lines += [f"{E(s['h'])}　{E(s['p'])}", f"<code>{bar(s['cur'] / s['goal'], 10)}</code> {s['cur']:g}／{s['goal']:g} {s['unit']}"]

    # 紅燈指標：列出目前數值與紅燈條件
    def red_rule(rule):
        seg = next((s for s in rule.split("｜") if "紅" in s), "")
        return re.sub(r"\s*紅.*$", "", seg).strip()
    reds = [i for i in out["indicators"] if i["level"] == "red"]
    if reds:
        lines += ["", "<b>紅燈指標</b>（數值｜紅燈條件）"]
        for i in reds:
            v = i["value"]
            vs = "—" if v is None else (f"{v:,.3f}".rstrip("0").rstrip(".") if abs(v) < 10 else f"{v:,.2f}")
            lines.append(f"🔴 {E(i['name'])} {vs} {E(i['unit'])}｜{E(red_rule(i.get('rule', '')))}")
            gz = emoji_gauge(i.get("gauge"), v)
            if gz:
                lines.append(gz)

    flips = [a for a in out["alerts"] if a["id"] in old and old[a["id"]] != a["on"]]
    if flips:
        lines += ["", "<b>變化</b>"]
        for a in flips:
            mark = ("🟢" if a["kind"] == "good" else "🔴") if a["on"] else "⚪"
            lines.append(f"{mark} {E(a['name'])}{'觸發' if a['on'] else '解除'}：{E(a['now'])}")
    on = [a for a in out["alerts"] if a["on"]]
    lines += ["", "<b>觸發中</b>" if on else "觸發中：無"]
    for a in on:
        lines.append(f"{'🟢' if a['kind'] == 'good' else '🔴'} {E(a['name'])}：{E(a['now'])}")
    if out["stale"]:
        lines += ["", f"⚠️ 資料停更：{E('、'.join(out['stale']))}，相關燈號可能失準"]
    elif old.get("stale"):
        lines += ["", "✅ 資料源已恢復"]
    url = os.environ.get("DASHBOARD_URL")
    if url:
        lines += ["", E(url)]
    return "\n".join(lines), bool(flips) or changed_phase



def _kb():
    """訊息底部的標準內嵌按鈕（所有 Telegram 版本都會顯示；Rich 內建的 tg-button 部分裝置不顯示）。"""
    url = os.environ.get("DASHBOARD_URL")
    return {"inline_keyboard": [[{"text": BTN_TEXT, "url": url}]]} if url else None


def _send_rich(token, chat, rich_html):
    """Bot API Rich Message（表格/折疊區/按鈕）。失敗會丟例外，由呼叫端退回舊版 digest。"""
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


def zone_gap(g, v, unit="", mult=1):
    """取代 emoji 色塊量尺：回傳「離下一個燈號差多少」的文字（紅→黃、黃→綠；綠燈則是離黃燈的緩衝）。"""
    if not g or v is None:
        return ""
    rank = {"red": 0, "yellow": 1, "green": 2}
    zs = g["zones"]
    cur = next((z for z in zs if z[0] <= v <= z[1]), zs[0] if v < zs[0][0] else zs[-1])
    lv = cur[2]
    fmt = lambda x: (lambda y: (f"{y:,.3f}".rstrip("0").rstrip(".") if abs(y) < 10 else f"{y:,.1f}") + unit)(x * mult)
    if lv == "green":
        nb = [z for z in zs if z[2] == "yellow"]
        edge = min((b for z in nb for b in (z[0], z[1])), key=lambda b: abs(b - v)) if nb else None
        return f"🟢 離黃燈還有 {fmt(abs(edge - v))}" if edge is not None else "🟢"
    want = "yellow" if lv == "red" else "green"
    nb = [z for z in zs if z[2] == want]
    if not nb:
        return ""
    edge = min((b for z in nb for b in (z[0], z[1])), key=lambda b: abs(b - v))
    return f"{'🟡' if want == 'yellow' else '🟢'} 差 {fmt(abs(edge - v))} 到{'黃' if want == 'yellow' else '綠'}燈"


def rich_digest(out, old):
    """與 digest() 同一份資訊，改成 Rich Message 版型：三問用表格、量尺與紅燈細節收進折疊區、連結改按鈕。"""
    E = html.escape
    dot = {"red": "🔴", "yellow": "🟡", "green": "🟢", "gray": "⚪"}

    changed_phase = old.get("phase") is not None and old["phase"] != out["phase"]
    h = [f"<h3>{['🟢', '🔴', '🔵', '🟢'][out['phase']]} 黃金錢荒｜{E(out['regime'])}</h3><p>{phase_days(out)}</p>"]
    if changed_phase:
        h.append(f"<blockquote>🔔 階段變化：{PHASES[old['phase']]} → <b>{E(out['regime'])}</b></blockquote>")
    h.append(f"<p>{phase_track(out)}</p><p>資金面紅燈 <b>{out['stress']}</b> 項</p>")
    gaps = [zone_gap(i.get("gauge"), i["value"], *a) for (_, i, *_x), a in zip(three(out), ((" bp",), (" 億", 10), ()))]
    h.append("<table bordered striped compact><tr><th>三問</th><th>狀態</th><th align=\"right\">數值</th></tr>"
             + "".join(f"<tr><td>{n}</td><td>{dot[i['level']]} <b>{w}</b></td><td align=\"right\">{E(v)}<br><sub>{E(gp)}</sub></td></tr>"
                       for (n, i, w, v, _), gp in zip(three(out), gaps))
             + "</table>")
    note = spread_note(three(out)[0][1])
    if note:
        h.append(f"<p>① {E(note)}</p>")
    h.append("<details><summary>門檻</summary><ul>" + "".join(f"<li>{n}　{E(ru)}</li>" for n, _, _, _, ru in three(out)) + "</ul></details>")
    h.append("<h4>下一步</h4>" + "".join(f"<p><b>{E(s['h'])}</b>　{E(s['p'])}<br><code>{bar(s['cur'] / s['goal'], 10)}</code> {s['cur']:g}／{s['goal']:g} {s['unit']}</p>" for s in out["next"]))

    def red_rule(rule):
        seg = next((s for s in rule.split("｜") if "紅" in s), "")
        return re.sub(r"\s*紅.*$", "", seg).strip()
    reds = [i for i in out["indicators"] if i["level"] == "red"]
    if reds:
        body = ""
        for i in reds:
            v = i["value"]
            vs = "—" if v is None else (f"{v:,.3f}".rstrip("0").rstrip(".") if abs(v) < 10 else f"{v:,.2f}")
            q = (i.get("gauge") or {}).get("q", "")
            body += (f"<tr><td>{E(i['name'])}{('<br><sub>' + E(q) + '</sub>') if q else ''}</td>"
                     f"<td align=\"right\"><b>{vs}</b> {E(i['unit'])}<br><sub>紅燈 {E(red_rule(i.get('rule', '')))}</sub></td>"
                     f"<td>{E(zone_gap(i.get('gauge'), v, ' ' + i['unit']))}</td></tr>")
        h.append(f"<details><summary>🔴 紅燈指標（{len(reds)}）</summary><table bordered striped compact>"
                 f"<tr><th>指標</th><th align=\"right\">數值</th><th>下一燈</th></tr>{body}</table></details>")

    flips = [a for a in out["alerts"] if a["id"] in old and old[a["id"]] != a["on"]]
    if flips:
        h.append("<h4>變化</h4><ul>" + "".join(
            f"<li>{('🟢' if a['kind'] == 'good' else '🔴') if a['on'] else '⚪'} {E(a['name'])}{'觸發' if a['on'] else '解除'}：{E(a['now'])}</li>"
            for a in flips) + "</ul>")
    on = [a for a in out["alerts"] if a["on"]]
    h.append("<h4>觸發中</h4><ul>" + "".join(f"<li>{'🟢' if a['kind'] == 'good' else '🔴'} {E(a['name'])}：{E(a['now'])}</li>" for a in on)
             + "</ul>" if on else "<p>觸發中：無</p>")
    if out["stale"]:
        h.append(f"<blockquote>⚠️ 資料停更：{E('、'.join(out['stale']))}，相關燈號可能失準</blockquote>")
    elif old.get("stale"):
        h.append("<p>✅ 資料源已恢復</p>")
    url = os.environ.get("DASHBOARD_URL")
    if url:
        h.append(f'<tg-button-row><tg-button type="url" style="primary" url="{E(url)}">開儀表板</tg-button></tg-button-row>')
    return "".join(h)


def notify(out):
    """DAILY=1：每天固定推日報。未設：只在警報／階段／資料停更有變化時推（GitHub Actions 用）。"""
    old = {}
    if os.path.exists(STATE):
        with open(STATE, encoding="utf-8") as f:
            old = json.load(f)
    new = {"phase": out["phase"], "stale": out["stale"], **{a["id"]: a["on"] for a in out["alerts"]}}
    msg, changed = digest(out, old)
    stale_changed = sorted(old.get("stale", [])) != sorted(out["stale"])
    with open(STATE, "w", encoding="utf-8") as f:
        json.dump(new, f, ensure_ascii=False)
    if not (os.environ.get("DAILY") or os.environ.get("FORCE_DIGEST") or changed or stale_changed):
        print("[tg] 警報、階段、資料狀態皆無變化，不推播")
        return
    token, chat = _token(), os.environ.get("TG_CHAT_ID")
    if not (token and chat):
        print("[tg] 未設定 token / TG_CHAT_ID，預定推播內容：\n" + msg)
        return
    try:  # 先送 Rich Message 版型；失敗（API 不支援／解析錯誤）退回原本的 HTML 文字版
        print("[tg] 已推播（Rich）", _send_rich(token, chat, rich_digest(out, old)))
        return
    except Exception as e:
        print("[tg] Rich 推播失敗，改舊版：", str(e)[:160])
    try:
        print("[tg] 已推播", _send(token, chat, msg))
    except Exception as e:  # HTML 解析失敗等 → 退純文字重送，確保一定送得出去
        print("[tg] HTML 推播失敗，改純文字：", str(e)[:120])
        plain = re.sub(r"</?b>", "", msg)
        print("[tg] 已推播（純文字）", _send(token, chat, html.unescape(plain), html_mode=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # 整個失敗也要通知，不靜默死掉
        tok, chat = _token(), os.environ.get("TG_CHAT_ID")
        if tok and chat:
            _send(tok, chat, f"⚠️ 黃金錢荒儀表板執行失敗：{str(e)[:300]}", html_mode=False)
        raise
