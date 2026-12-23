# -*- coding: utf-8 -*-
"""每日對帳：把頁面正在用的數字，逐筆拿去比對另一個獨立來源，寫 data/sources.json、sources.js。
沒有免費第二來源的項目明列「單一來源」，不充當已核對。任何一項抓不到第二來源，標「今天沒比對到」，不影響其他項。
"""
import csv, io, json, os, statistics as st, sys
from datetime import datetime, timedelta, timezone
sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import importlib.util  # noqa: E402
import update as U, yh  # noqa: E402

_sp = importlib.util.spec_from_file_location("consensus_update", os.path.join(ROOT, "consensus", "scripts", "update.py"))
C = importlib.util.module_from_spec(_sp)
_sp.loader.exec_module(C)
SINCE = (datetime.now(timezone.utc) - timedelta(days=130)).strftime("%Y-%m-%d")
load = lambda *p: json.load(open(os.path.join(ROOT, *p), encoding="utf-8"))


def fred(sid):
    key = os.environ.get("FRED_API_KEY", "").strip()
    if key:
        try:
            return {d: v for d, v in U._fred_api(sid, key) if d >= SINCE}
        except Exception as e:
            print(f"  [warn] {e}，改試公開 CSV")
    txt = U.get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}&cosd={SINCE}", tries=3, deadline=40)
    return {r[0]: float(r[1]) for r in csv.reader(io.StringIO(txt)) if len(r) > 1 and r[0][:2] == "20" and r[1] not in ("", ".")}


def same(a, b, tol):
    """同日逐筆比。tol＝容許差。"""
    ds = sorted(d for d in set(a) & set(b) if d >= SINCE)
    if len(ds) < 8:
        raise RuntimeError(f"只有 {len(ds)} 筆可比")
    bad = [d for d in ds if abs(a[d] - b[d]) > tol]
    return {"n": len(ds), "bad": len(bad), "max": round(max(abs(a[d] - b[d]) for d in ds), 4), "badDays": bad[-3:]}


def same_release(full, second, path, keep=10):
    """官方檔每天重發，舊日期的值約一個月內都會再修；FRED 晚半天轉載，週末不更新，兩邊常差一版。
    每版（以最後日期辨識）存一份，只拿與第二來源同一版的來比；沒有同一版就當今天沒比對到。"""
    try:
        with open(path, encoding="utf-8") as f:
            vers = json.load(f)
    except (OSError, ValueError):
        vers = {}
    vers[max(full)] = {d: v for d, v in full.items() if d >= SINCE}
    vers = {k: vers[k] for k in sorted(vers)[-keep:]}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(vers, f, separators=(",", ":"))
    b = second()
    if max(b) not in vers:
        raise RuntimeError(f"FRED 是 {max(b)} 版，手上只有 {'、'.join(vers)}")
    return same(vers[max(b)], b, .05)


def main():
    G, H = load("data", "data.json"), load("data", "history.json")
    R, B, L = load("consensus", "data", "data.json"), load("borrow", "data", "data.json"), load("delever", "data", "data.json")
    ind = {i["id"]: i for i in G["indicators"]}
    date = lambda j, part: next((s.get("asof") or s.get("date") for s in j["sources"] if part in s["name"]), None)
    rows = []

    def add(name, pages, src, asof, second="", fn=None, tol=None, stale=False):
        r = {"name": name, "pages": pages, "src": src, "asof": (asof or "")[:10], "second": second, "stale": bool(stale), "state": "single"}
        if fn:
            try:
                x = fn()
                r.update(x)
                r["state"] = "ok" if x["bad"] == 0 else "diff"
            except Exception as e:
                r["state"], r["err"] = "skip", str(e)[:80]
        rows.append(r)
        print(f"  {r['state']:6} {name}｜{r['asof']}｜{second}｜{ {k: r[k] for k in ('n', 'bad', 'max', 'badDays', 'corr', 'err') if k in r} }")
    gs = lambda n: n in G["stale"]
    ohlc = lambda sym: {r["d"]: r["c"] for r in yh.closed(yh.daily(sym, SINCE))}

    sp = {d: v for d, v in H["spread"]}

    def spread():
        a, b = fred("SOFR"), fred("IORB")
        return same(sp, {d: round((a[d] - b[d]) * 100, 1) for d in a if d in b}, .05)
    add("隔夜資金利差 SOFR − IORB", "黃金錢荒", "紐約聯儲", ind["spread"]["date"], "FRED SOFR、IORB", spread, stale=gs("SOFR"))

    def soma():   # H.4.1 把抗通膨債的通膨補償算進去，SOMA 總額沒有，加回來才能比
        comp = {r["asOfDate"]: float(r.get("tipsInflationCompensation") or 0) / 1e9
                for r in json.loads(U.get("https://markets.newyorkfed.org/api/soma/summary.json"))["soma"]["summary"]}
        return same({d: v + comp[d] for d, v in H["soma"] if d in comp}, {d: v / 1000 for d, v in fred("WSHOSHO").items()}, 1)
    add("聯儲持有證券", "黃金錢荒", "紐約聯儲 SOMA", ind["rmp"]["date"], "聯準會 H.4.1（FRED WSHOSHO）", soma, stale=gs("聯儲持有證券"))
    add("財政部帳戶 TGA", "黃金錢荒", "財政部每日現金報表", ind["tga"]["date"], "聯準會 H.4.1（FRED WDTGAL）",
        lambda: same(dict(ind["tga"]["series"]), {d: v / 1000 for d, v in fred("WDTGAL").items()}, .2), stale=gs("TGA"))
    add("銀行準備金", "黃金錢荒", "聯準會 H.4.1", ind["reserves"]["date"], stale=gs("銀行準備金"))
    add("逆回購與常備回購用量", "黃金錢荒", "紐約聯儲（FRED）", ind["rrp"]["date"], "紐約聯儲操作紀錄",
        lambda: same(dict(ind["rrp"]["series"]), dict(U._nyrp("Reverse Repo")), .05), stale=gs("逆回購"))
    add("美債實際殖利率", "黃金錢荒・借錢成本", "財政部", ind["tips"]["date"], "FRED DFII10 對財政部檔案",
        lambda: same(dict(ind["tips"]["series"]), dict(U._tips10()), .005), stale=gs("實際利率"))

    def gold():
        gc, gl = ohlc("GC=F"), ohlc("GLD")
        ds = sorted(set(gc) & set(gl))
        x = [gc[b] / gc[a] - 1 for a, b in zip(ds, ds[1:])]
        y = [gl[b] / gl[a] - 1 for a, b in zip(ds, ds[1:])]
        c = st.correlation(x, y)
        return {"n": len(x), "corr": round(c, 2), "bad": int(c < .8)}
    add("黃金期貨日線", "黃金錢荒・總覽", "Yahoo GC=F", ind["drawdown"]["date"], "GLD 同日報酬相關", gold, stale=gs("黃金期貨"))
    add("GLD 期權關卡", "黃金錢荒", "Cboe 延遲報價", (ind["gld"].get("levels") or {}).get("asof"), stale=gs("GLD 期權鏈"))
    add("COMEX 投機持倉", "黃金錢荒", "CFTC 週報", ind["cot"]["date"], stale=gs("COMEX 持倉"))

    rs = lambda part: any(part in x for x in R.get("stale", []))
    vix = C.cboe("VIX")
    add("VIX", "共識崩塌", "Cboe", max(vix), "FRED VIXCLS", lambda: same(vix, fred("VIXCLS"), .005), stale=rs("波動率"))
    v3 = C.cboe("VIX3M")
    add("VIX3M", "共識崩塌", "Cboe", max(v3), "FRED VXVCLS", lambda: same(v3, fred("VXVCLS"), .005), stale=rs("波動率"))
    add("市場同步 COR3M", "共識崩塌", "Cboe", max(C.cboe("COR3M")), stale=rs("波動率"))
    add("做市商 Gamma", "共識崩塌", "SqueezeMetrics", date(R, "Gamma"), stale=rs("Gamma"))
    add("看跌看漲比", "共識崩塌", "Cboe 每日統計", date(R, "看跌"), stale=rs("看跌"))
    add("政策不確定指數", "共識崩塌", "policyuncertainty.com", date(R, "政策"), "FRED USEPUINDXD（同一版）",
        lambda: same_release(dict(C.epu_daily()), lambda: fred("USEPUINDXD"), os.path.join(ROOT, "data", "epu_versions.json")), stale=rs("政策"))
    vol = {n: C.cboe(n) for n in ("VXN", "GVZ")}
    add("NAS100 波動指數 VXN", "總覽", "Cboe", max(vol["VXN"]), "FRED VXNCLS", lambda: same(vol["VXN"], fred("VXNCLS"), .005))
    add("黃金波動指數 GVZ", "總覽", "Cboe", max(vol["GVZ"]), "FRED GVZCLS", lambda: same(vol["GVZ"], fred("GVZCLS"), .005))
    try:
        N = load("data", "range.json")
        add("振幅預估", "總覽", "Yahoo 日線與 Cboe 波動指數", N["asof"], stale=N["asof"] < max(vol["VXN"]))
        add("CPI、非農、聯準會日程", "總覽", "美國勞工統計局、聯準會", N["updated"], stale=bool(N.get("short", N["miss"])))
    except (OSError, ValueError, KeyError) as e:
        print("  [warn] 振幅預估沒有資料：", str(e)[:80])
    spx = ohlc("^GSPC")
    add("S&P 500", "全部", "Yahoo", max(spx), "FRED SP500", lambda: same(spx, fred("SP500"), .02))
    ndx = ohlc("^NDX")
    add("NAS100", "總覽・共識崩塌", "Yahoo", max(ndx), "FRED NASDAQ100", lambda: same(ndx, fred("NASDAQ100"), .5))
    add("信用債 ETF（HYG、LQD、IEF）", "借錢成本", "Yahoo 還原收盤", B["asof"], stale=any("ETF" in x for x in B["stale"]))
    y2 = dict(B["sig"]["y2S"])
    add("美債 2 年期殖利率", "借錢成本", "財政部", max(y2), "FRED DGS2", lambda: same(y2, fred("DGS2"), .005), stale=any("美債" in x for x in B["stale"]))
    add("ICE 信用利差", "借錢成本", "ICE（FRED 轉載）", date(B, "ICE"), stale=any("ICE" in x for x in B["stale"]))
    add("債市波動 MOVE", "去槓桿", "Yahoo（ICE 指數）", L["asof"], stale=any("MOVE" in x for x in L["stale"]))
    add("融資餘額", "去槓桿", "FINRA 月報", date(L, "融資"), stale=any("融資" in x for x in L["stale"]))
    add("四大雲端資本支出", "去槓桿", "SEC 季報 XBRL", date(L, "雲端"), stale=any("雲端" in x for x in L["stale"]))

    try:
        with open(os.path.join(ROOT, "data", "sources.json"), encoding="utf-8") as f:
            was = {r["name"] for r in json.load(f)["rows"] if r["state"] == "diff"}
    except (OSError, ValueError):
        was = set()
    out = {"updated": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"), "rows": rows}
    txt = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    for fn, t in (("sources.json", txt), ("sources.js", f"window.SRC={txt};")):
        with open(os.path.join(ROOT, "data", fn), "w", encoding="utf-8") as f:
            f.write(t)
    n = lambda s: sum(r["state"] == s for r in rows)
    print(f"[ok] 來源 {len(rows)}｜一致 {n('ok')}｜有差異 {n('diff')}｜單一來源 {n('single')}｜今天沒比對到 {n('skip')}｜停更 {sum(r['stale'] for r in rows)}")
    warn([r for r in rows if r["state"] == "diff" and r["name"] not in was])


def warn(rows):
    """第一次對不上第二來源時推一則；同一項持續對不上不重複推。停更由各頁自己的推播負責。"""
    if not rows:
        return
    how = lambda r: f"與 GLD 的同日報酬相關只有 {r['corr']}（{r['n']} 筆）" if "corr" in r else f"與 {r['second']} 比對 {r['n']} 筆，{r['bad']} 筆不同"
    txt = "⚠️ 資料對不上第二來源\n" + "\n".join(f"・{r['name']}（{r['src']}）{how(r)}" for r in rows)
    tok, chat = U._token(), os.environ.get("TG_CHAT_ID")
    if not (tok and chat):
        print("[tg] 未設定 token／TG_CHAT_ID，預定推播內容：\n" + txt)
        return
    try:
        print("[tg] 已推播", U._send(tok, chat, txt, html_mode=False))
    except Exception as e:
        print("[tg] 推播失敗：", str(e)[:120])


if __name__ == "__main__":
    main()
