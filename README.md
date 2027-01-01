# 美股資金面儀表板

每個交易日追蹤四件事：隔夜資金缺不缺、低評等公司借錢貴不貴、靠借錢買股的人有沒有在還錢、市場是不是擠在同一邊。

**網站：** https://hwayu000.github.io/USstock_cashflow_index/

## 分頁
| 分頁 | 路徑 | 內容 |
|---|---|---|
| 總覽 | `app/index.html`（首頁 `index.html` 轉到這裡；原版總覽留在 `classic.html`） | 四項指標、觸發中的警示、下一個交易日的振幅預估、重大事件日程、與 S&P 500／NAS100／GOLD 對照的走勢、每項資料的來源與核對結果 |
| 黃金錢荒 | `liquidity/` | 錢荒、補水、修復三階段；歷次事件對照；國債結算日曆 |
| 借錢成本 | `borrow/` | 借錢成本指數 0–100 |
| 去槓桿 | `delever/` | 去槓桿指數 0–100、融資餘額、四大雲端資本支出 |
| 共識崩塌 | `consensus/` | 共識崩塌指數 0–100、博弈態切換訊號 |

每頁各有一份「機制說明」。

## 資料來源
紐約聯儲、聯準會、美國財政部、勞工統計局、FRED、CFTC、FINRA、SEC、Cboe、SqueezeMetrics、Yahoo Finance、policyuncertainty.com、Naver（KOSPI 備援）。

`scripts/audit.py` 每天拿第二來源逐筆比對，結果列在總覽最下方；沒有免費第二來源的項目會標「單一來源」。資料由 GitHub Actions 在交易日自動更新。

圖表使用 [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/)。

## 振幅預估
`scripts/range.py` 估下一個交易日的最高減最低，只估大小，不估方向。用到波動指數（VIX、VXN、GVZ）、近 5 日與 20 日平均振幅、做市商 Gamma 正負、CPI、非農、聯準會決議與提早收盤日。係數每 63 個交易日用之前的資料重估，頁面上的命中率都是樣本外結果。GOLD 用 GLD 在美股時段的振幅。事件日期存在 `data/events.json`。

## 字級
字級與字重統一定義在 `type.css`，其他檔案只取用變數；`scripts/typecheck.py` 會在推送時檢查。

## 本機預覽
```
py scripts/update.py
py consensus/scripts/update.py
py borrow/scripts/update.py
py delever/scripts/update.py
py scripts/range.py
py scripts/audit.py
```
完成後直接開啟 `index.html`。

---
本專案僅供資訊參考，不構成投資建議。
