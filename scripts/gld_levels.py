# -*- coding: utf-8 -*-
"""GLD 期權關卡：每天用 Cboe 延遲報價的期權鏈重算，不寫死價位。
最大痛點：45 日內未平倉最多的到期日，使買賣權總內在價值最小的履約價。
Gamma 翻轉位：45 日內到期的合約，假設造市商持有買權、賣出賣權，總 Gamma 由負轉正的價位。
免費來源沒有歷史期權鏈，這兩個價位無法回測，只當作當日參考。
"""
import json, math, re, urllib.request
from collections import defaultdict
from datetime import datetime

URL = "https://cdn-api.cboe.com/api/global/delayed_quotes/options/GLD.json"
HEAD = {"User-Agent": "Mozilla/5.0 (gold-liquidity-dashboard)", "Referer": "https://www.cboe.com/", "Origin": "https://www.cboe.com", "Accept": "application/json"}
MAX_DAYS, RATE = 45, 0.037


def levels(j):
    data = j["data"]
    asof = data["last_trade_time"][:10]   # 報價所屬交易日（美東）；timestamp 是 UTC，收盤後常已跨日
    now = datetime.strptime(asof, "%Y-%m-%d")
    spot = float(data["current_price"])
    book = defaultdict(lambda: {"C": {}, "P": {}})
    for o in data["options"]:
        m = re.match(r"^GLD(\d{6})([CP])(\d{8})$", o["option"])
        if m:
            book[m.group(1)][m.group(2)][int(m.group(3)) / 1000] = (float(o.get("open_interest") or 0), float(o.get("iv") or 0))
    near = {e: v for e, v in book.items() if 0 < (datetime.strptime(e, "%y%m%d") - now).days <= MAX_DAYS}
    if len(near) < 3:
        raise RuntimeError(f"GLD 期權鏈 {MAX_DAYS} 日內只有 {len(near)} 個到期日")
    oi = {e: sum(x[0] for s in "CP" for x in v[s].values()) for e, v in near.items()}
    e = max(oi, key=oi.get)
    if oi[e] < 10000:
        raise RuntimeError(f"GLD 期權未平倉只有 {oi[e]:.0f}，資料不完整")
    C, P = near[e]["C"], near[e]["P"]
    pain = min(sorted(set(C) | set(P)), key=lambda k: sum((k - x) * v[0] for x, v in C.items() if x < k) + sum((x - k) * v[0] for x, v in P.items() if x > k))

    def gamma(px):
        g = 0
        for ex, v in near.items():
            T = (datetime.strptime(ex, "%y%m%d") - now).days / 365
            for sign, side in ((1, "C"), (-1, "P")):
                for k, (n, iv) in v[side].items():
                    if n > 0 and iv > .01:
                        d1 = (math.log(px / k) + (RATE + iv * iv / 2) * T) / (iv * math.sqrt(T))
                        g += sign * n * math.exp(-d1 * d1 / 2) / (px * iv * math.sqrt(T)) * px * px
        return g
    grid = [spot * (.85 + .005 * i) for i in range(61)]
    vals = [gamma(p) for p in grid]
    flips = [grid[i] + (grid[i + 1] - grid[i]) * -vals[i] / (vals[i + 1] - vals[i]) for i in range(60) if vals[i] < 0 <= vals[i + 1]]
    return {"asof": asof, "spot": spot, "expiry": f"20{e[:2]}-{e[2:4]}-{e[4:]}", "oi": int(oi[e]), "pain": round(pain, 1),
            "flip": round(min(flips, key=lambda x: abs(x - spot)), 1) if flips else None}


def fetch():
    with urllib.request.urlopen(urllib.request.Request(URL, headers=HEAD), timeout=60) as r:
        return levels(json.loads(r.read()))


if __name__ == "__main__":
    print(fetch())
