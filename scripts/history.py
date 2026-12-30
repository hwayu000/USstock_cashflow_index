# -*- coding: utf-8 -*-
"""歷次錢荒回推：用與儀表板相同的口徑，把 2018 年以來每一天判成 錢荒／補水／修復，
並抓 NQ、ES、黃金日線，算出每次事件期間指數的表現。輸出 data/history.json 與 history.js。

資料源（皆免金鑰）：
  SOFR、聯邦基金目標區間 → 紐約聯儲 Markets API
  IORB → 由 update.py 傳入 FRED 序列；沒有的日期改用目標區間上限 + 技術調整
  聯儲持有證券總額（算四週淨買進）→ 紐約聯儲 SOMA summary；用總額才不會把房貸債到期改買短債算成放水；total 不含抗通膨債的通膨補償
  NQ=F、ES=F、GC=F 日線 → Yahoo

IORB（2021/7 前為 IOER）= 目標區間上限 + 技術調整（下表），與聯儲公告一致。

判定規則（逐日狀態機）：
  進入錢荒：近 5 個一般交易日中有 ≥3 天 SOFR−IORB > 5bp
            月初月底與 12/24–1/3 的季節性跳升不計入，當天也不觸發（見 season()）
  轉入補水：錢荒中聯儲持有證券四週淨增 ≥ 200 億美元
  錢荒解除：SOFR−IORB 連續 3 個交易日 ≤ 0（與儀表板「錢荒解除」推播條件相同）
  修復期　：解除後 20 個交易日
"""
import bisect, json, os, sys, time, urllib.request
from datetime import date, datetime, timedelta, timezone

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import yh  # noqa: E402
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "history.json")
UA = {"User-Agent": "Mozilla/5.0 (gold-liquidity-dashboard)"}
BEGIN = "2018-04-02"  # SOFR 起始日

# IOER／IORB 相對目標區間上限的技術調整（bp），生效日起算
IOR_OFFSET = [("2000-01-01", 0), ("2018-06-14", -5), ("2018-12-20", -10), ("2019-05-02", -15),
              ("2019-09-19", -20), ("2020-01-30", -15), ("2021-06-17", -10)]

SYMS = [("NQ", "NQ=F", "NAS100 期貨"), ("ES", "ES=F", "S&P 500 期貨"), ("GC", "GC=F", "GOLD 期貨")]
RECOVER_DAYS = 20
AFTER_DAYS = 60

# 事件名稱（依起始日對應；未列出者用年月）
NAMES = {"2018-12": "2018 年底", "2019-04": "2019 上半", "2019-09": "2019/9 回購危機",
         "2020-03": "2020/3 疫情", "2024-12": "2024 年底", "2025-10": "2025/10"}


def get(url, tries=4, deadline=90):
    """總時限保護（同 update.py）：避免對方極慢吐資料時無限拖住。"""
    for i in range(tries):
        try:
            t0 = time.time()
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                buf = []
                while True:
                    chunk = r.read(65536)
                    if not chunk:
                        break
                    buf.append(chunk)
                    if time.time() - t0 > deadline:
                        raise TimeoutError(f"超過總時限 {deadline}s")
                return b"".join(buf).decode("utf-8")
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(4 * (i + 1))


def nyfed(path):
    end = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    rows = json.loads(get(f"https://markets.newyorkfed.org/api/rates/{path}/search.json?startDate={BEGIN}&endDate={end}"))["refRates"]
    return {r["effectiveDate"]: r for r in rows}


def soma_total():
    rows = json.loads(get("https://markets.newyorkfed.org/api/soma/summary.json"))["soma"]["summary"]
    return [(r["asOfDate"], float(r["total"]) / 1e9) for r in rows if r["asOfDate"] >= "2017-12-01"]


def yahoo_ohlc(sym):
    return [[r["d"]] + [round(r[k], 2) for k in "ohlc"] for r in yh.closed(yh.daily(sym, "2018-04-02")) if None not in (r["o"], r["h"], r["l"])]


def offset(d):
    return [o for dd, o in IOR_OFFSET if dd <= d][-1]


PHASE_NO = {"normal": 0, "crunch": 1, "refill": 2, "recover": 3}


def _good_friday(y):
    a, b, c = y % 19, y // 100, y % 100
    d, e = divmod(b, 4)
    h = (19 * a + b - d - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    i, k = divmod(c, 4)
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    n, p = divmod(h + l - 7 * m + 114, 31)
    return date(y, n, p + 1) - timedelta(days=2)


def _workday(t):
    """會落在月初月底的休市日只有：週末、陣亡將士紀念日、勞動節、耶穌受難日、元旦。"""
    if t.weekday() > 4 or t == _good_friday(t.year):
        return False
    if t.month == 1 and (t.day == 1 or (t.day == 2 and t.weekday() == 0)):
        return False
    if t.month == 5 and t.weekday() == 0 and t.day >= 25:
        return False
    return not (t.month == 9 and t.weekday() == 0 and t.day <= 7)


def season(d):
    """資金利差每年固定會跳高的日子：回傳 "年底"／"月底"／"月初"，一般日回傳 ""。只看日曆，不看未來資料。"""
    t = date.fromisoformat(d)
    if (t.month == 12 and t.day >= 24) or (t.month == 1 and t.day <= 3):
        return "年底"
    if not _workday(t):
        return ""
    for step, name in ((1, "月底"), (-1, "月初")):
        u = t + timedelta(days=step)
        while u.month == t.month and not _workday(u):
            u += timedelta(days=step)
        if u.month != t.month:
            return name
    return ""


def classify(spread, net_at):
    """逐日狀態機：頁面卡片、圖表色帶、TG 推播都只用這一份結果。回傳 (區段, 目前狀態)。"""
    bands, st, left = [], "normal", 0
    win = []   # 最近 5 個一般交易日的利差
    for i, (d, v) in enumerate(spread):
        plain = not season(d)
        if plain:
            win = (win + [v])[-5:]
        if st in ("normal", "recover") and plain and sum(x > 5 for x in win) >= 3:
            st = "crunch"
        elif st in ("crunch", "refill"):
            if i >= 2 and all(x <= 0 for _, x in spread[i - 2:i + 1]):
                st, left = "recover", RECOVER_DAYS
            elif st == "crunch" and net_at(d) >= 20:
                st = "refill"
        elif st == "recover":
            left -= 1
            if left <= 0:
                st = "normal"
        if bands and bands[-1]["phase"] == st:
            bands[-1]["to"] = d
            bands[-1]["n"] += 1
        else:
            bands.append({"phase": st, "from": d, "to": d, "n": 1})
    cold = 0
    for _, x in reversed(spread):
        if x > 0:
            break
        cold += 1
    b = bands[-1]
    live = {"phase": b["phase"], "no": PHASE_NO[b["phase"]], "since": b["from"], "day": b["n"], "asof": spread[-1][0],
            "hot5": sum(x > 5 for x in win), "season": season(spread[-1][0]), "cold": min(cold, 3), "recoverDays": RECOVER_DAYS}
    return [{k: x[k] for k in ("phase", "from", "to")} for x in bands if x["phase"] != "normal"], live


def build(iorb=None):
    """iorb：[[日期, IORB %], ...]。有當天 IORB 就直接相減，不必等紐約聯儲晚一小時公布的 EFFR。"""
    sofr, effr = nyfed("secured/sofr"), nyfed("unsecured/effr")
    ior = dict(iorb or [])
    spread = []
    for d in sorted(sofr):
        if d in ior:
            spread.append((d, round((sofr[d]["percentRate"] - ior[d]) * 100, 1)))
        elif d in effr:
            spread.append((d, round((sofr[d]["percentRate"] - effr[d]["targetRateTo"]) * 100 - offset(d), 1)))

    soma = soma_total()
    net = [(soma[i][0], soma[i][1] - soma[i - 4][1]) for i in range(4, len(soma))]
    nd = [d for d, _ in net]

    def net_at(d):
        i = bisect.bisect_right(nd, d) - 1
        return net[i][1] if i >= 0 else 0

    bands, live = classify(spread, net_at)

    # 把 錢荒→補水→修復 串成事件
    episodes = []
    for b in bands:
        if b["phase"] == "crunch":
            key = b["from"][:7]
            episodes.append({"key": key, "name": NAMES.get(key, key.replace("-", "/")), "crunch": [b["from"], b["to"]]})
        elif episodes:
            episodes[-1][b["phase"]] = [b["from"], b["to"]]
    for e in episodes:
        seg = [x for d, x in spread if e["crunch"][0] <= d <= e["crunch"][1]]
        e["peak"] = max(seg) if seg else None
        e["days"] = len(seg)

    if live["phase"] != "normal" and episodes:   # 尚未回到平常的最後一次事件＝本次
        episodes[-1]["live"] = True
        live["refilled"] = "refill" in episodes[-1]   # 這一次有沒有經過補水

    # 指數日線與事件表現
    px, stats = {}, {}
    for key, sym, _ in SYMS:
        try:
            px[key] = yahoo_ohlc(sym)
        except Exception as ex:
            print("[err] yahoo", sym, ex)
            px[key] = []
    for e in episodes:
        e["stats"] = {}
        for key, _, _ in SYMS:
            rows = px[key]
            if not rows:
                continue
            dates = [r[0] for r in rows]
            i0 = max(0, bisect.bisect_left(dates, e["crunch"][0]) - 1)  # 錢荒前一日收盤為基準
            end = e.get("refill", e["crunch"])[1] if "refill" in e else e["crunch"][1]
            i1 = min(len(rows) - 1, bisect.bisect_right(dates, end) - 1)
            base = rows[i0][4]
            low = min(r[3] for r in rows[i0:i1 + 1])
            s = {"during": round((rows[i1][4] / base - 1) * 100, 1), "dd": round((low / base - 1) * 100, 1)}
            if "recover" in e:
                j0 = bisect.bisect_left(dates, e["recover"][0])
                j1 = j0 + AFTER_DAYS
                if j0 < len(rows) and j1 < len(rows):
                    s["after"] = round((rows[j1][4] / rows[j0][4] - 1) * 100, 1)
            e["stats"][key] = s

    out = {
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "rule": {"enter": "5 日內 ≥3 天 SOFR−IORB > 5bp（不算月初月底與年底）", "refill": "聯儲四週淨買債 ≥ 200 億美元",
                 "exit": "SOFR−IORB 連續 3 日 ≤ 0", "recover": f"解除後 {RECOVER_DAYS} 個交易日", "after": AFTER_DAYS},
        "symbols": [{"key": k, "sym": s, "name": n} for k, s, n in SYMS],
        "bands": bands, "live": live, "episodes": episodes, "px": px,
        "spread": [[d, v] for d, v in spread],
        "soma": [[d, round(v, 1)] for d, v in soma[-60:]],   # 聯儲持有證券，十億美元（週三值）
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    txt = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(txt)
    with open(OUT[:-2], "w", encoding="utf-8") as f:
        f.write("window.HIST=" + txt + ";")
    print(f"[ok] history 區段={len(bands)} 事件={len(episodes)} " + " ".join(f"{k}={len(v)}" for k, v in px.items()))
    for e in episodes:
        print("  ", e["name"], e["crunch"], "補水" if "refill" in e else "", "修復" if "recover" in e else "", e["stats"])
    return out


if __name__ == "__main__":
    build()
