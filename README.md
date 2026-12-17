# 美股資金面儀表板

每個交易日追蹤四件事：隔夜資金缺不缺、低評等公司借錢貴不貴、靠借錢買股的人有沒有在還錢、市場是不是擠在同一邊。

**網站：** https://hwayu000.github.io/USstock_cashflow_index/

## 分頁
| 分頁 | 路徑 | 內容 |
|---|---|---|
| 總覽 | `index.html` | 四項指標、觸發中的警示、與 S&P 500／納指 100／黃金對照的走勢、每項資料的來源與核對結果 |
| 黃金錢荒 | `liquidity/` | 錢荒、補水、修復三階段；歷次事件對照；國債結算日曆 |
| 借錢成本 | `borrow/` | 借錢成本指數 0–100 |
| 去槓桿 | `delever/` | 去槓桿指數 0–100、融資餘額、四大雲端資本支出 |
| 共識崩塌 | `consensus/` | 共識崩塌指數 0–100、博弈態切換訊號 |

每頁各有一份「機制說明」。

## 資料來源
紐約聯儲、美國財政部、FRED、CFTC、FINRA、SEC、Cboe、SqueezeMetrics、Yahoo Finance、policyuncertainty.com、Naver（KOSPI 備援）。

`scripts/audit.py` 每天拿第二來源逐筆比對，結果列在總覽最下方；沒有免費第二來源的項目會標「單一來源」。資料由 GitHub Actions 在交易日自動更新。

圖表使用 [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/)。

## 字級
字級與字重統一定義在 `type.css`，其他檔案只取用變數；`scripts/typecheck.py` 會在推送時檢查。

## 本機預覽
```
py scripts/update.py
py consensus/scripts/update.py
py borrow/scripts/update.py
py delever/scripts/update.py
py scripts/audit.py
```
完成後直接開啟 `index.html`。

---
本專案僅供資訊參考，不構成投資建議。
