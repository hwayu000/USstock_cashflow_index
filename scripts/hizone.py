"""高區段落統計（共識崩塌、借錢成本共用）。

規則事先宣告、不依結果調整：
- 一段高區：指數 ≥ THR 的那天為第 1 天；前 GAP 個交易日內曾在高區者視為同一段延續（避免在門檻上下來回被拆成多段）。
- 最深跌幅：進高區當天收盤起 WIN 個交易日內的最低收盤，記錄出現在第幾個交易日與跌幅。
- 持續：首次跌回 THR 以下、首次回到 COOL 以下各需幾個交易日。
"""
import statistics as st

THR, COOL, GAP, WIN = 75, 60, 21, 63


def _q(xs, p):
    """線性內插分位數。"""
    xs = sorted(xs)
    if not xs:
        return None
    k = (len(xs) - 1) * p
    lo = int(k)
    hi = min(lo + 1, len(xs) - 1)
    return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)


def episodes(series, thr=THR, cool=COOL, gap=GAP, win=WIN):
    """series：[(日期, 指數或 None, 收盤)]，依日期排序。回傳每段高區的統計。"""
    eps, last_hi = [], None
    n = len(series)
    for i, (d, s, c) in enumerate(series):
        if s is None or s < thr:
            continue
        if last_hi is None or i - last_hi > gap:
            e = {"d": d, "i": i, "score": round(s, 1), "close": c}
            # 首次跌回 thr 以下、回到 cool 以下（以「第 1 天＝進高區當天」計，回傳的是經過的交易日數）
            e["exit"] = next((j - i for j in range(i + 1, n) if series[j][1] is not None and series[j][1] < thr), None)
            e["cool"] = next((j - i for j in range(i + 1, n) if series[j][1] is not None and series[j][1] < cool), None)
            fut = [series[j][2] for j in range(i, min(n, i + win + 1))]
            m = min(range(len(fut)), key=lambda k: fut[k])
            e["troughDay"], e["drop"] = m, round((fut[m] / c - 1) * 100, 1)
            e["full"] = len(fut) == win + 1
            eps.append(e)
        last_hi = i
    return eps


def summary(series, since=None, thr=THR, cool=COOL):
    """歷史統計＋本次狀態。since：回測起點（含）。"""
    ser = [x for x in series if since is None or x[0] >= since]
    eps = episodes(ser, thr, cool)
    done = [e for e in eps if e["full"]]
    out = {"thr": thr, "coolThr": cool, "win": WIN, "gap": GAP, "n": len(done), "from": ser[0][0] if ser else None}
    if done:
        td = [e["troughDay"] for e in done]
        dr = [e["drop"] for e in done]
        ex = [e["exit"] for e in eps if e["exit"] is not None]
        co = [e["cool"] for e in eps if e["cool"] is not None]
        out.update({
            "troughDay": {"med": st.median(td), "q1": _q(td, .25), "q3": _q(td, .75)},
            "drop": {"med": round(st.median(dr), 1), "q1": round(_q(dr, .25), 1), "q3": round(_q(dr, .75), 1),
                     "le5": sum(x <= -5 for x in dr), "le10": sum(x <= -10 for x in dr)},
            "exit": {"med": st.median(ex), "q1": _q(ex, .25), "q3": _q(ex, .75), "n": len(ex)} if ex else None,
            "cool": {"med": st.median(co), "q1": _q(co, .25), "q3": _q(co, .75), "n": len(co)} if co else None,
            "eps": [{k: e[k] for k in ("d", "score", "troughDay", "drop", "exit", "cool")} for e in done],
        })
    # 平常對照：任一天之後 WIN 個交易日內的最深跌幅
    bd = []
    for i in range(len(ser) - WIN):
        c0 = ser[i][2]
        bd.append((min(x[2] for x in ser[i:i + WIN + 1]) / c0 - 1) * 100)
    if bd:
        out["base"] = {"drop": round(st.median(bd), 1), "le5": round(100 * sum(x <= -5 for x in bd) / len(bd)),
                       "le10": round(100 * sum(x <= -10 for x in bd) / len(bd))}
    # 本次：最新一天仍在高區，或最近一段尚未結束
    if eps and ser and ser[-1][1] is not None and ser[-1][1] >= thr:
        e = eps[-1]
        closes = [x[2] for x in ser[e["i"]:]]
        streak = 0
        for x in reversed(ser):
            if x[1] is None or x[1] < thr:
                break
            streak += 1
        out["now"] = {"d": e["d"], "day": len(ser) - e["i"], "streak": streak, "ret": round((closes[-1] / e["close"] - 1) * 100, 1),
                      "maxDrop": round((min(closes) / e["close"] - 1) * 100, 1)}
    return out


def _r(a, b):
    a, b = round(a), round(b)
    return f"{a}" if a == b else f"{a}–{b}"


def lines(h, spx="S&P 500"):
    """推播用文字（純文字，呼叫端自行 escape）。回傳 (本次, 歷史)。"""
    if not h or not h.get("n"):
        return [], []
    now = []
    if h.get("now"):
        x = h["now"]
        if x.get("streak", x["day"]) < x["day"]:
            now.append(f"這次連續在高區第 {x['streak']} 天；本段自 {x['d']} 起算（{h['gap']} 個交易日內曾在高區視為同一段），今天第 {x['day']} 個交易日")
        else:
            now.append(f"本次 {x['d']} 進入高區，今天第 {x['day']} 個交易日")
        now.append(f"{spx} 自 {x['d']} 收盤至今 {x['ret']:+.1f}%，期間最深 {x['maxDrop']:+.1f}%")
    t, d = h["troughDay"], h["drop"]
    hist = [f"{h['from'][:4]} 年起進入高區 {h['n']} 段：之後 {h['win']} 個交易日內，{spx} 最低點中位出現在第 {round(t['med'])} 個交易日"
            f"（中間一半落在第 {_r(t['q1'], t['q3'])} 天，分散），跌幅中位 {d['med']:+.1f}%，{d['le5']} 段跌超過 5%、{d['le10']} 段跌超過 10%"]
    if h.get("base"):
        b = h["base"]
        hist.append(f"對照平常任一天：{h['win']} 個交易日內跌幅中位 {b['drop']:+.1f}%，跌超過 5% 的比例 {b['le5']}%、超過 10% 為 {b['le10']}%"
                    f"（高區為 {round(100 * d['le5'] / h['n'])}%／{round(100 * d['le10'] / h['n'])}%）")
        dm, d5 = d["med"] - b["drop"], 100 * d["le5"] / h["n"] - b["le5"]
        hist.append("→ 以 " + str(h["win"]) + " 個交易日看，高區之後的跌幅" + (
            "較平常深" if dm <= -1 or d5 >= 10 else "較平常淺" if dm >= 1 and d5 <= -10 else "與平常相近，指數高代表風險升高，不代表接著一定跌"))
    if h.get("exit"):
        hist.append(f"高區持續中位 {round(h['exit']['med'])} 個交易日（中間一半 {_r(h['exit']['q1'], h['exit']['q3'])} 天）才跌回 {h['thr']} 以下")
    if h.get("cool"):
        hist.append(f"回到 {h['coolThr']} 以下（離開偏高）中位 {round(h['cool']['med'])} 個交易日（中間一半 {_r(h['cool']['q1'], h['cool']['q3'])} 天）")
    if h["n"] < 10:
        hist.append(f"只有 {h['n']} 段樣本，數字僅供參考")
    return now, hist
