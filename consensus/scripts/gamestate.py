# -*- coding: utf-8 -*-
"""博弈態三組切換訊號（依 2026-06 節目〈市場 5 種博弈態〉的門檻，規則先寫定再回測，不依結果調整）。

節目原文門檻 → 本程式定義（節目沒給的回看窗與資料口徑在此寫明）：
  第一組 臨界（震盪→絞殺）：VIX 從 20 升到 30；看跌看漲比從 0.7 升破 1.0；訂單毒性（VPIN，無公開日資料，不做）
      → 今日 VIX ≥ 30 且前 20 個交易日內 VIX 曾 ≤ 20；今日 P/C ≥ 1.0 且前 20 個交易日內 P/C 曾 ≤ 0.7
  第二組 峰值過後（絞殺→衰退）：VIX 從 30 以上跌到 25 以下並穩定 2–4 週；期權恐慌溢價從頂峰回落 30–50%；P/C 從 1.2 回到 0.9
      → 前 60 個交易日內 VIX 曾 ≥ 30，且最近 10 個交易日 VIX 全 < 25；VIX 較該段高點回落 ≥ 30%；
        前 60 個交易日內 P/C 曾 ≥ 1.2 且今日 ≤ 0.9
  第三組 靜默（衰退→冷卻）：VIX 在 20 以下超過 10 個交易日；ADX 從 30 以上掉到 20 以下；成交量連續 5 日低於正常
      → VIX 連續 ≥ 10 個交易日 < 20；前 60 個交易日內 ADX(14) 曾 > 30 且今日 < 20；
        最近 5 個交易日 S&P 500 成交量全低於前 50 日均量
P/C 用 Cboe 每日公布的 TOTAL PUT/CALL RATIO；ADX 與成交量用 S&P 500 指數日線（Yahoo）。
"""

LOOK = 20      # 第一組「從 A 升到 B」的回看窗
EPISODE = 60   # 第二、三組「曾經到過」的回看窗（約 3 個月）
STABLE = 10    # 第二組「穩定 2 週」
QUIET = 10     # 第三組 VIX < 20 的連續天數
VOLN, VOLAVG = 5, 50


def adx(rows, n=14):
    """Wilder ADX；rows = [[d, o, h, l, c, v], ...]，回傳與 rows 對齊的 list（暖機期為 None）。"""
    out = [None] * len(rows)
    tr = pdm = ndm = None
    dx = []
    for i in range(1, len(rows)):
        h, l, pc = rows[i][2], rows[i][3], rows[i - 1][4]
        up, dn = h - rows[i - 1][2], rows[i - 1][3] - l
        t = max(h - l, abs(h - pc), abs(l - pc))
        p = up if up > dn and up > 0 else 0.0
        m = dn if dn > up and dn > 0 else 0.0
        if i <= n:
            tr = (tr or 0) + t; pdm = (pdm or 0) + p; ndm = (ndm or 0) + m
            if i < n:
                continue
        else:
            tr = tr - tr / n + t; pdm = pdm - pdm / n + p; ndm = ndm - ndm / n + m
        pdi, ndi = 100 * pdm / tr if tr else 0, 100 * ndm / tr if tr else 0
        dx.append(100 * abs(pdi - ndi) / (pdi + ndi) if pdi + ndi else 0)
        if len(dx) == n:
            out[i] = sum(dx) / n
        elif len(dx) > n:
            out[i] = (out[i - 1] * (n - 1) + dx[-1]) / n
    return out


def build(spx, vix, pc):
    """spx: S&P 500 日線 [[d,o,h,l,c,v]]；vix: {d: close}；pc: {d: total P/C}。
    回傳逐日列：各子條件布林與數值。只取三者皆有資料的日子（P/C 缺值時該組 P/C 條件視為未成立）。"""
    ax = adx(spx)
    rows = []
    for i, r in enumerate(spx):
        d = r[0]
        if d not in vix:
            continue
        rows.append({"d": d, "vix": vix[d], "pc": pc.get(d), "adx": ax[i], "vol": r[5] or None, "spx": r[4], "o": r[1], "h": r[2], "l": r[3]})
    for i, r in enumerate(rows):
        V = [x["vix"] for x in rows[max(0, i - LOOK):i]]
        P = [x["pc"] for x in rows[max(0, i - LOOK):i] if x["pc"] is not None]
        VE = [x["vix"] for x in rows[max(0, i - EPISODE):i + 1]]
        PE = [x["pc"] for x in rows[max(0, i - EPISODE):i + 1] if x["pc"] is not None]
        AE = [x["adx"] for x in rows[max(0, i - EPISODE):i + 1] if x["adx"] is not None]
        # 第一組
        r["vix_min20"] = min(V) if V else None
        r["pc_min20"] = min(P) if P else None
        r["pc_max60"] = max(PE) if PE else None
        r["adx_max60"] = max(AE) if AE else None
        r["g1_vix"] = r["vix"] >= 30 and bool(V) and min(V) <= 20
        r["g1_pc"] = r["pc"] is not None and r["pc"] >= 1.0 and bool(P) and min(P) <= 0.7
        # 第二組
        peak = max(VE)
        last = [x["vix"] for x in rows[max(0, i - STABLE + 1):i + 1]]
        r["vix_peak"] = peak
        r["vix_max10"] = max(last)
        r["vix_drop"] = 1 - r["vix"] / peak if peak else 0
        r["g2_vix"] = peak >= 30 and len(last) == STABLE and max(last) < 25
        r["g2_prem"] = peak >= 30 and r["vix_drop"] >= 0.30
        r["g2_pc"] = r["pc"] is not None and bool(PE) and max(PE) >= 1.2 and r["pc"] <= 0.9
        # 第三組
        k = 0
        for x in reversed(rows[:i + 1]):
            if x["vix"] < 20:
                k += 1
            else:
                break
        r["vix_quiet_days"] = k
        r["g3_vix"] = k >= QUIET
        r["g3_adx"] = r["adx"] is not None and bool(AE) and max(AE) > 30 and r["adx"] < 20
        vols = [x["vol"] for x in rows[max(0, i - VOLN - VOLAVG + 1):i + 1]]
        ok = len(vols) == VOLN + VOLAVG and all(vols)
        if ok:
            low = 0
            for j in range(VOLN):
                idx = len(vols) - VOLN + j
                base = sum(vols[idx - VOLAVG:idx]) / VOLAVG
                low += vols[idx] < base
            r["vol_low_days"] = low
            r["g3_vol"] = low == VOLN
        else:
            r["vol_low_days"] = None
            r["g3_vol"] = False
        r["g1"] = r["g1_vix"] and r["g1_pc"]
        r["g2"] = r["g2_vix"] and r["g2_prem"] and r["g2_pc"]
        r["g3"] = r["g3_vix"] and r["g3_adx"] and r["g3_vol"]
    return rows


NAMES = {1: ("臨界時刻", "震盪 → 絞殺"), 2: ("峰值過後", "絞殺 → 衰退"), 3: ("深水靜默", "衰退 → 冷卻")}


def _fwd(closes, i, h):
    if i + h >= len(closes):
        return None
    return closes[i + h] / closes[i] - 1, min(c / closes[i] - 1 for c in closes[i + 1:i + h + 1])


def _stats(closes, idx, h):
    xs = [x for x in (_fwd(closes, i, h) for i in idx) if x]
    if not xs:
        return {"n": 0, "med": None, "up": None, "dd5": None}
    xs.sort(key=lambda x: x[0])
    med = xs[len(xs) // 2][0] if len(xs) % 2 else (xs[len(xs) // 2 - 1][0] + xs[len(xs) // 2][0]) / 2
    return {"n": len(xs), "med": round(med, 4), "up": round(sum(x[0] > 0 for x in xs) / len(xs), 3),
            "dd5": round(sum(x[1] < -0.05 for x in xs) / len(xs), 3)}


def summarize(rows, since="2006-11-01"):
    """頁面與警示用：今日子條件、各組最近觸發日、觸發首日之後 21／63 日 SPX 報酬（對照全期）。"""
    rows = [r for r in rows if r["d"] >= since]
    closes = [r["spx"] for r in rows]
    L = rows[-1]
    f1 = lambda v, d=2: "—" if v is None else f"{v:.{d}f}"
    out = {"asof": L["d"], "from": rows[0]["d"], "base": {h: _stats(closes, range(len(rows)), n) for h, n in (("h21", 21), ("h63", 63))}, "groups": []}
    for k in (1, 2, 3):
        key = f"g{k}"
        on = [i for i, r in enumerate(rows) if r[key] and (i == 0 or not rows[i - 1][key])]
        pre = lambda x: None if x is None else bool(x)
        if k == 1:
            conds = [
                {"name": "VIX 從 20 升到 30", "v": f1(L["vix"]), "em": "≥ 30 且 20 日內曾 ≤ 20", "ok": L["g1_vix"],
                 "m": {"v": L["vix"], "th": 30, "lo": 10, "hi": 45, "dir": "ge", "pt": "20 日內曾 ≤ 20", "pre": pre(L["vix_min20"] is not None and L["vix_min20"] <= 20)}},
                {"name": "看跌看漲比 0.7 → 1.0", "v": f1(L["pc"]), "em": "≥ 1.0 且 20 日內曾 ≤ 0.7", "ok": None if L["pc"] is None else L["g1_pc"],
                 "m": {"v": L["pc"], "th": 1.0, "lo": 0.5, "hi": 1.4, "dir": "ge", "pt": "20 日內曾 ≤ 0.7", "pre": pre(L["pc_min20"] is not None and L["pc_min20"] <= 0.7)}},
                {"name": "訂單毒性 VPIN", "v": "—", "em": "無免費資料", "ok": None, "m": None},
            ]
        elif k == 2:
            conds = [
                {"name": "VIX 近 10 日最高", "v": f1(L["vix_max10"]), "em": f"60 日高點 {f1(L['vix_peak'])}；近 10 日須全 < 25", "ok": L["g2_vix"],
                 "m": {"v": L["vix_max10"], "th": 25, "lo": 10, "hi": 45, "dir": "lt", "pt": "60 日內曾 ≥ 30", "pre": L["vix_peak"] >= 30}},
                {"name": "恐慌溢價自高點回落", "v": f"−{L['vix_drop'] * 100:.0f}%", "em": "VIX 較 60 日高點 ≥ 30%（高點須 ≥ 30）", "ok": L["g2_prem"],
                 "m": {"v": round(L["vix_drop"] * 100, 1), "th": 30, "lo": 0, "hi": 70, "dir": "ge", "unit": "%", "pt": "60 日高點 ≥ 30", "pre": L["vix_peak"] >= 30}},
                {"name": "看跌看漲比 1.2 → 0.9", "v": f1(L["pc"]), "em": "≤ 0.9 且 60 日內曾 ≥ 1.2", "ok": None if L["pc"] is None else L["g2_pc"],
                 "m": {"v": L["pc"], "th": 0.9, "lo": 0.5, "hi": 1.4, "dir": "le", "pt": "60 日內曾 ≥ 1.2", "pre": pre(L["pc_max60"] is not None and L["pc_max60"] >= 1.2)}},
            ]
        else:
            conds = [
                {"name": "VIX 在 20 以下", "v": f"{L['vix_quiet_days']} 日", "em": "連續 ≥ 10 個交易日", "ok": L["g3_vix"],
                 "m": {"v": L["vix_quiet_days"], "th": 10, "lo": 0, "hi": 20, "dir": "ge", "unit": " 日"}},
                {"name": "趨勢強度 ADX", "v": f1(L["adx"], 1), "em": "< 20 且 60 日內曾 > 30", "ok": L["g3_adx"],
                 "m": {"v": None if L["adx"] is None else round(L["adx"], 1), "th": 20, "lo": 0, "hi": 50, "dir": "lt", "pt": "60 日內曾 > 30", "pre": pre(L["adx_max60"] is not None and L["adx_max60"] > 30)}},
                {"name": "成交量低於 50 日均量", "v": "—" if L["vol_low_days"] is None else f"{L['vol_low_days']}／5 日", "em": "連續 5 個交易日", "ok": L["g3_vol"],
                 "m": {"v": L["vol_low_days"], "th": 5, "lo": 0, "hi": 5, "dir": "ge", "unit": " 日"}},
            ]
        out["groups"].append({"k": k, "name": NAMES[k][0], "tr": NAMES[k][1], "on": bool(L[key]),
                              "last": rows[on[-1]]["d"] if on else None, "n": len(on),
                              "bt": {"h21": _stats(closes, on, 21), "h63": _stats(closes, on, 63)}, "conds": conds})
    return out


def series(rows, since="2006-11-01"):
    """前端圖表用：逐日 [日期, 收, 三組成立位元（1=臨界、2=峰值過後、4=深水靜默）, 開, 高, 低, VIX, P/C, ADX, 成交量(百萬)]。
    前三欄順序不變（舊版前端只讀前三欄）。"""
    r2 = lambda v, d=2: None if v is None else round(v, d)
    return [[r["d"], round(r["spx"], 2), (1 if r["g1"] else 0) | (2 if r["g2"] else 0) | (4 if r["g3"] else 0),
             r2(r.get("o")), r2(r.get("h")), r2(r.get("l")), r2(r["vix"]), r2(r["pc"]), r2(r["adx"], 1),
             None if not r["vol"] else round(r["vol"] / 1e6)]
            for r in rows if r["d"] >= since]


def asset_bt(rows, ohlc, since="2006-11-01"):
    """同一組觸發日套到其他資產（納指、黃金）：收盤對齊博弈態交易日，缺值沿用前一日。
    回傳 {"base": {h21, h63}, "g": {k: {h21, h63}}, "ohlc": 與 series() 對齊的 [開,高,低,收]（無資料為 None）}。"""
    rows = [r for r in rows if r["d"] >= since]
    m = {x[0]: x for x in ohlc}
    closes, aligned, last = [], [], None
    for r in rows:
        x = m.get(r["d"])
        if x:
            last = x[4]
            aligned.append([round(x[1], 2), round(x[2], 2), round(x[3], 2), round(x[4], 2)])
        else:
            aligned.append(None)
        closes.append(last)
    start = next((i for i, c in enumerate(closes) if c is not None), len(closes))
    out = {"base": {h: _stats(closes, range(start, len(rows)), n) for h, n in (("h21", 21), ("h63", 63))}, "g": {}, "ohlc": aligned}
    for k in (1, 2, 3):
        key = f"g{k}"
        on = [i for i, r in enumerate(rows) if i >= start and r[key] and (i == 0 or not rows[i - 1][key])]
        out["g"][k] = {"h21": _stats(closes, on, 21), "h63": _stats(closes, on, 63)}
    return out
