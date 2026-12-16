# C2C 價格過濾 (c2c-price-filter)

在旋轉拍賣、蝦皮、Facebook Marketplace 與 Coupang 酷澎的商品搜尋頁，過濾異常價格、過期已售出與同賣家洗版，並在頁頂顯示這一頁剩下的均價與中位數。

現有比價工具多半只做新品目錄價。二手搜尋頁的噪音不一樣：1 元起標引流、99999 這類占位假價、已售出仍留在結果裡，以及同一賣家連續洗版。這個擴充功能只處理這個缺口。解析、過濾與統計都在瀏覽器本機完成，不把頁面內容送到開發者的伺服器。

## 核心功能

1. **搜尋結果淨化**
   - 價格異常：低於最低價、高於最高價、占位假價（例如 `99999`、`123456`、五位數以上重複數字或連號），以及有效樣本足夠時用四分位距（IQR）標出的離群值。
   - 已售出超過保留天數：卡片被判定為已售出，且刊登相對時間大於「已售保留天數」（預設 `3`）。已售出但頁面沒有日期時，預設也會過濾。
   - 同賣家重複洗版：同一賣家在本次搜尋結果的出現次序大於上限（預設 `3`）時，第 4 筆起標記為洗版。
   - 預設以半透明呈現被過濾的卡片，可改成完全隱藏。
2. **Shadow DOM 即時均價與中位數橫幅**
   - 只統計「這一次搜尋頁、且未被過濾」的有效價格。
   - 橫幅顯示平台名稱、均價、中位數與過濾筆數。橫幅畫在 Shadow DOM 裡，樣式不跟拍賣網站的 CSS 互相污染。
   - 這是當前頁面的即時摘要，不是跨日、跨站的歷史成交資料庫。
3. **Popup 自訂設定與版本更新檢查**
   - 點擴充功能圖示開啟 Popup。變更會寫入 `chrome.storage.sync`，並同步到目前作用中的分頁。
   - 可調項目：總開關、顯示方式（半透明 / 完全隱藏）、最低價、最高價、已售保留天數、同賣家上限、是否排除 IQR 離群值、是否過濾沒有日期的已售出商品、各平台開關、重設預設值。
   - Header 顯示目前版號（例如 `v0.1.0`）。「檢查更新」只在按下按鈕時查詢 GitHub Releases。
   - Popup 底部有 Ko-fi 贊助卡。咖啡杯圖示是本機 SVG，由 DOM API 建立。

預設設定：啟用過濾、半透明、最低價 `10`、最高價 `99999`、IQR 離群值開啟（至少 5 筆有效價格才計算）、已售保留 `3` 天、過濾沒有日期的已售出、同賣家上限 `3`、四個平台都開啟。

## 支援平台與限制

Content Script 只注入 `public/manifest.json` 的這 7 條 `matches`：

| 匹配 | 平台 |
| :--- | :--- |
| `https://tw.carousell.com/*` | 旋轉拍賣台灣站 |
| `https://carousell.com/*` | 旋轉拍賣主站 |
| `https://shopee.tw/*` | 蝦皮台灣 |
| `https://www.facebook.com/marketplace*` | Facebook Marketplace 桌面版 |
| `https://m.facebook.com/marketplace*` | Facebook Marketplace 行動版 |
| `https://www.tw.coupang.com/*` | Coupang 酷澎台灣站 |
| `https://tw.coupang.com/*` | Coupang 酷澎台灣站（根網域） |

| 平台 | 搜尋頁怎麼認 | 賣家怎麼認 | 限制 |
| :--- | :--- | :--- | :--- |
| 旋轉拍賣 | 主機為 `carousell.com` 或其子網域，且路徑不是商品頁 `/p/...` | 卡片內指向 `/u/{seller}` 的連結 | Manifest 只授權 `tw.carousell.com` 與 `carousell.com`。其他國家子網域即使轉接器認得，也不會被注入 |
| 蝦皮 | 主機為 `shopee.tw`（含子網域），且網址解不出單一商品身份時視為搜尋頁 | 從商品網址解析 `shopId`，當作 `sellerId` | 只支援 `shopee.tw`。現代網址 `-i.{shopId}.{itemId}` 與舊網址 `/product/{shopId}/{itemId}` 都會解析。商品詳情頁不掛橫幅、不過濾 |
| Facebook Marketplace | `www.facebook.com` 或 `m.facebook.com`，路徑在 `/marketplace` 底下，且不是單一商品頁 `/marketplace/item/...` | 搜尋卡片通常沒有賣家 id。沒有 `sellerId` 時，用正規化標題（只留字母與數字、長度至少 4）把重複洗版歸成同一組 | 賣家身份是標題近似，不是帳號 id。只處理 Marketplace 路徑，不注入整個 facebook.com |
| Coupang 酷澎 | 主機為 `tw.coupang.com` 或其子網域（如 `www.tw.coupang.com`），且路徑不是商品頁 `/products/...` 或 `/vp/products/...` | 搜尋卡片通常沒有賣家 id。沒有 `sellerId` 時，用正規化標題（只留字母與數字、長度至少 4）把重複洗版歸成同一組 | Manifest 只授權 `www.tw.coupang.com/*` 與 `tw.coupang.com/*`。商品詳情頁（`/products/...`、`/vp/products/...`）不掛橫幅、不過濾；抓價會跳過 `<del>` / `<s>` 原價並忽略 `/np/products/brand-shop` 品牌館連結 |

其他限制：

- 商品詳情頁（旋轉拍賣 `/p/...`、蝦皮單一商品網址、Marketplace `/marketplace/item/...`、Coupang `/products/...` 與 `/vp/products/...`）會清掉效果，不顯示橫幅。
- 價格、售出狀態與相對時間都從頁面上公開的卡片文字解析。網站改版後，選擇器或文案一變就可能抓不到。
- 行情數字只代表目前這一頁過濾後剩下的標價，不能當成成交均價或投資建議。
- 沒有帳號系統、沒有分析 SDK、沒有遠端程式碼。設定只放在 `chrome.storage.sync` 的鍵 `c2cPriceFilterConfig`。

## 安裝方式

### 1. Chrome Web Store

上架通過後，可在 Chrome Web Store 搜尋「C2C 價格過濾」安裝。從商店安裝的版本由 Chrome Web Store 自動更新，不需要手動下載 zip，也不需要到 `chrome://extensions/` 重新載入。

### 2. GitHub Releases 手動載入

1. 到 [Releases](https://github.com/GlenSHIHSHIH/c2c-price-filter/releases) 下載 `c2c-price-filter-v<version>.zip`（目前為 `c2c-price-filter-v0.2.0.zip`）。
2. 解壓 zip。解壓後的資料夾根目錄要直接看得到 `manifest.json`。
3. 打開 `chrome://extensions/`。
4. 開啟右上角「開發人員模式」。
5. 點「載入未封裝項目」，選擇解壓後的資料夾。

以「載入未封裝項目」安裝時，Chrome 不會自動更新這個資料夾。新版請再下載 zip，或使用 Popup 的「檢查更新」前往 Releases。

本機開發則是先 `pnpm run build`，再對 `dist/` 資料夾載入未封裝項目。改過程式後要重新 build，並在 `chrome://extensions/` 按重新載入。

## 版號管理與 Chrome Extension 更新

`package.json` 的 `version` 與 `public/manifest.json` 的 `version` 必須相同。`pnpm run zip` 會再讀取建置後的 `dist/manifest.json`，三者不一致就會中止打包。

Popup 以 `chrome.runtime.getManifest().version` 顯示目前版號。若讀不到，徽章回退為 `v0.2.0`。按下「檢查更新」才會請求 GitHub Releases API，比對 `major.minor.patch` 後顯示已是最新、有新版本，或連線失敗。檢查期間按鈕會停用並顯示「檢查中…」。

推送 `v*` tag，或手動執行 `.github/workflows/release.yml` 時，GitHub Actions 會：

1. 用 pnpm 10.28.0 與 Node.js 22 安裝依賴（`pnpm install --frozen-lockfile`）。
2. 執行 `scripts/verify-release-version.mjs`，確認 `package.json` 與 `public/manifest.json` 版號一致。若是 tag 觸發，`GITHUB_REF_NAME` 必須等於 `v<version>`。
3. 執行 `pnpm run typecheck`、`pnpm run test`、`pnpm run zip`。
4. 用 `gh` 建立或更新 GitHub Release，並附上 `c2c-price-filter-v<version>.zip`。Release 已存在時改為 `gh release upload --clobber`。
5. 上傳 Chrome Web Store 的步驟會把 `CHROME_EXTENSION_ID`、`CHROME_CLIENT_ID`、`CHROME_CLIENT_SECRET`、`CHROME_REFRESH_TOKEN` 放進環境變數。四個都有值時才執行 `npx --yes chrome-webstore-upload-cli@3.5.0 upload --source c2c-price-filter-v<version>.zip --auto-publish` 並送審；任一未設定就跳過，不讓這個選配步驟失敗。GitHub Actions 不能在 `if` 條件裡讀取 `secrets`，所以改在步驟內判斷，且不會把密鑰寫進日誌。這版 CLI 會把 `--auto-publish` 當成上傳後送審。環境變數名稱是 `EXTENSION_ID`、`CLIENT_ID`、`CLIENT_SECRET`、`REFRESH_TOKEN`。

`manifest.json` 不設定自訂 `update_url`。Chrome Web Store 不接受已上架擴充功能自帶更新網址；寫入這個欄位會無法送審，商店也無法代為自動更新。因此：

- 從 Chrome Web Store 安裝的使用者，由商店推送更新。
- 從 GitHub 手動載入的使用者，用 Popup「檢查更新」或 Releases 頁面取得新版 zip。

## 本機開發與打包

工作目錄是專案根目錄。需要 Node.js 與 pnpm。

```bash
pnpm install
pnpm run typecheck
pnpm run test
pnpm run build
pnpm run zip
```

| 指令 | 作用 |
| :--- | :--- |
| `pnpm run typecheck` | `tsc --noEmit` |
| `pnpm run test` | `vitest run` |
| `pnpm run build` | 先建 Content Script，再以 `--mode popup` 建 Popup |
| `pnpm run zip` | 先執行 `build`，再把 `dist/` 內容壓成 zip |
| `pnpm run generate:icons` | 產生占位用的 16 / 48 / 128 PNG。正式上架請改用自己的圖 |

`pnpm run zip` 會在專案根目錄產出 `c2c-price-filter-v<version>.zip`。檔名版號來自 `package.json`。zip 在 `dist/` 裡打包，所以 `manifest.json` 位於 zip 根目錄，不會多包一層 `dist/`。

```bash
unzip -l c2c-price-filter-v0.2.0.zip
```

清單應直接看得到 `manifest.json`、`content.js`、`icons/`、`popup/`。

## 贊助

這個擴充功能免費、沒有廣告、也不追蹤。若它幫你少看一些假價與洗版，可以到 Ko-fi 請我喝杯咖啡：

https://ko-fi.com/M5I62BSS6T

Popup 裡的咖啡杯是套件內的 SVG，只有點擊連結時才會打開上述網址。

## 隱私權實務規範（Privacy practices）

中文在前，英文接在同一欄，方便直接貼上 Chrome Web Store。

### 1. 單一用途說明（Single purpose description）

在搜尋頁面（旋轉拍賣、蝦皮、Facebook Marketplace、Coupang 酷澎）自動過濾異常價格、陳舊已售出與同賣家洗版商品，並在頁面頂部即時計算有效商品的均價與中位數。
On marketplace and shopping search pages (Carousell, Shopee, Facebook Marketplace, and Coupang), filter abnormal prices, stale sold items, and repeated seller spam, and display the real-time average and median of the remaining prices at the top of the page.

### 2. `storage` 權限理由（`chrome.storage.sync`）

用於在瀏覽器的同步儲存空間（chrome.storage.sync）保存使用者的過濾設定（包含價格上下限、已售出天數門檻、同賣家洗版上限、半透明或隱藏模式與各平台開關）。這些資料是偏好設定，不含個人識別資訊，也不會傳給開發者的伺服器。
Used to persist the user's filter preferences (price thresholds, sold-item age limit, seller spam cap, dimmed or hidden display mode, and per-platform toggles) in chrome.storage.sync. The stored data is settings only. It does not include personal information and is not sent to a developer server.

### 3. `activeTab` 權限理由

僅在使用者點擊擴充功能彈出視窗（Popup）調整過濾條件或開關時，將最新設定同步傳送至目前作用中的拍賣分頁並即時重新套用過濾，不會在背景存取其他分頁。
Used only when the user opens the extension popup and changes a filter or toggle, to send the updated configuration to the currently active marketplace tab so the page reapplies the filter immediately. Other tabs are not read in the background.

### 4. Host permissions 理由（7 個 matches）

host 範圍與 Content Script 的 matches 一對一，只有以下 7 條，沒有 `<all_urls>`：`https://tw.carousell.com/*`、`https://carousell.com/*`、`https://shopee.tw/*`、`https://www.facebook.com/marketplace*`、`https://m.facebook.com/marketplace*`、`https://www.tw.coupang.com/*`、`https://tw.coupang.com/*`。擴充功能只在這些搜尋與列表頁讀取頁面上公開的商品卡片標題、價格、賣家與售出狀態，在本機完成過濾與行情統計並插入頁頂統計橫幅，不把頁面資料傳到外部伺服器。
Host access matches the content script list one to one. There is no `<all_urls>`. The seven patterns are `https://tw.carousell.com/*`, `https://carousell.com/*`, `https://shopee.tw/*`, `https://www.facebook.com/marketplace*`, `https://m.facebook.com/marketplace*`, `https://www.tw.coupang.com/*`, and `https://tw.coupang.com/*`. On those search pages the extension reads publicly visible listing title, price, seller, and sold status, filters them locally, and inserts the statistics banner. Page data is not sent to an external server.

### 5. 遠端程式碼與資料使用（Remote code and data usage）

遠端程式碼：選「否，我未使用遠端程式碼」。
Remote code: select “No, I am not using remote code.”

JS、CSS、SVG 與圖示都在套件內。沒有遠端 script，沒有 eval，沒有 new Function。Ko-fi 圖示是套件內的 SVG，只有使用者點擊後才開啟 https://ko-fi.com/M5I62BSS6T。
All JS, CSS, SVG, and icons are packaged inside the extension. There is no remote script, no eval, and no new Function. The Ko-fi mark is a local SVG, and https://ko-fi.com/M5I62BSS6T opens only after the user clicks it.

手動「檢查更新」只在使用者主動點擊 Popup 按鈕時，讀取 https://api.github.com/repos/GlenSHIHSHIH/c2c-price-filter/releases/latest 回傳的 JSON 版本資訊（`tag_name` 與 `html_url`）。這個請求不會在背景發送，也不會在瀏覽頁面、擴充功能啟動或計時器裡送出。回應只用來比較版號與決定釋出頁連結，不會被當成程式執行。請求不附帶設定、頁面內容、商品標題、價格或任何使用者資料。`html_url` 必須以 `https://github.com/GlenSHIHSHIH/c2c-price-filter/` 開頭，否則改連到官方 Releases 頁。
The manual update check runs only after the user clicks the button in the popup. It reads JSON version information (`tag_name` and `html_url`) from https://api.github.com/repos/GlenSHIHSHIH/c2c-price-filter/releases/latest. The extension does not send this request in the background, while browsing, when the extension starts, or on a timer. The response is used only to compare version numbers and choose a release link. It is not executed. The request does not include settings, page content, listing titles, prices, or any other user data. `html_url` is accepted only when it starts with `https://github.com/GlenSHIHSHIH/c2c-price-filter/`; otherwise the link falls back to the official Releases page.

資料使用：所有資料收集類型都不要勾選，包含個人識別資訊、健康、財務與付款、驗證資訊、個人通訊、位置、網頁瀏覽紀錄、使用者活動與網站內容。開發者沒有接收這些資料的伺服器。價格過濾、行情統計與設定都留在瀏覽器裡。
Data usage: leave every data-collection type unchecked, including personally identifiable information, health, financial and payment information, authentication information, personal communications, location, web browsing history, user activity, and website content. The developer does not run a server that receives this data. Price filtering, market statistics, and settings stay in the browser.

最後勾選「我聲明我的資料使用情形遵守《Chrome 線上應用程式商店開發人員計畫政策》」。
Then check the certification: I certify that my data usage complies with the Chrome Web Store Developer Program Policies.

## 多國語系支援（10 Languages & RTL）

本擴充功能內建 **10 種介面語系**（含阿拉伯文 RTL 版面），涵蓋 Chrome 商店資訊（`public/_locales/*/messages.json`）、Popup 設定面板、頁頂統計橫幅與卡片過濾原因標籤：

| 語系代碼 | 顯示名稱 | 備註 |
| :--- | :--- | :--- |
| `en` | English | 預設回退語系與 Chrome `default_locale` |
| `zh-TW` | 繁體中文 | `zh-TW` / `zh-HK` / `zh-MO` / `zh-Hant` 自動對應 |
| `zh-CN` | 简体中文 | `zh` / `zh-CN` / `zh-SG` / `zh-Hans` 自動對應 |
| `es` | Español | 西班牙文 |
| `hi` | हिन्दी | 印地文 |
| `ar` | العربية | 阿拉伯文（自動啟用 `dir="rtl"` 由右至左排版） |
| `pt-BR` | Português (Brasil) | 巴西葡萄牙文（所有 `pt*` 標籤自動對應） |
| `fr` | Français | 法文 |
| `ru` | Русский | 俄文 |
| `ja` | 日本語 | 日文 |

### 語系切換方式

1. **自動偵測（`auto`，預設值）**：開啟擴充功能時依序讀取 `chrome.i18n.getUILanguage()` 與 `navigator.language` 解析對應語系，未命中支援清單時回退至 `en`。
2. **Popup 手動切換**：於 Popup 頂端的「語言 / Language」下拉選單選擇任一語系後，設定會立即寫入 `chrome.storage.sync`（`FilterConfig.locale`），Popup 介面、`<html lang>` / `dir`（含 RTL）與當前分頁的統計橫幅／過濾原因會即時切換，無須重新開啟視窗。

