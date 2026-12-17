# -*- coding: utf-8 -*-
"""Yahoo 日線：全站唯一一份抓法。
日期規則：美東 18:00 後開始的期貨時段算下一個交易日。時間戳加「交易所時差＋6 小時」再取日期，
夏令、冬令、韓股、期貨都對得上（只加目前時差會讓夏令時間的期貨日線整段早一天）。
"""
import json, time, urllib.parse, urllib.request
from datetime import datetime, timezone

UA = {"User-Agent": "Mozilla/5.0 (liquidity-dashboard)"}


def trade_date(ts, gmtoffset):
    return datetime.fromtimestamp(ts + gmtoffset + 6 * 3600, timezone.utc).strftime("%Y-%m-%d")


def parse(j):
    r = j["chart"]["result"][0]
    q, off = r["indicators"]["quote"][0], r["meta"].get("gmtoffset", 0)
    adj = (r["indicators"].get("adjclose") or [{}])[0].get("adjclose") or q["close"]
    rows = {}
    for i, t in enumerate(r["timestamp"]):
        d, c = trade_date(t, off), q["close"][i]
        if c is None or c <= 0 or datetime.strptime(d, "%Y-%m-%d").weekday() > 4:
            continue
        rows[d] = {"d": d, "o": q["open"][i], "h": q["high"][i], "l": q["low"][i], "c": c,
                   "v": (q.get("volume") or [None] * (i + 1))[i], "a": adj[i]}
    return [rows[d] for d in sorted(rows)]


def daily(sym, start="2005-01-01", tries=4, timeout=40):
    p1 = int(datetime.strptime(start, "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp())
    url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}"
           f"?period1={p1}&period2={int(time.time())}&interval=1d")
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                out = parse(json.loads(r.read()))
            if not out:
                raise ValueError(f"{sym} 回傳空資料")
            return out
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(3 * (i + 1))


def closed(rows, now=None, close_utc=21):
    """去掉還沒收盤的當日那根（UTC 21 點前不採計當天；夏令時間美股 20 點收盤，同樣安全）。"""
    now = now or datetime.now(timezone.utc)
    today = now.strftime("%Y-%m-%d")
    return [r for r in rows if r["d"] < today or (r["d"] == today and now.hour >= close_utc)]
