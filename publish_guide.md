# C2C 價格過濾（c2c-price-filter）上架指南

本文件收錄 `c2c-price-filter` 的需求規格、本機開發與打包流程，以及 Chrome Web Store 商店資訊與隱私權實務的可直接貼上範例。

- 套件版本：`0.2.0`（`package.json` 與 `public/manifest.json` 必須保持相同）
- 原始碼目錄：`/Users/glen/Desktop/chrome_extension/c2c-price-filter`
- 上架資產目錄：`/Users/glen/Desktop/chrome_extension/c2c-price-filter/upload_chrome_extension`
- Manifest：V3
- 宣告權限：`storage`、`activeTab`，以及下方 Host permissions
- 商店說明只貼純文字。Chrome Web Store 不支援 HTML、Markdown 連結語法或內嵌圖片。

---

## 1. 專案需求與痛點摘要

### 1.1 現況缺口

現有比價擴充功能幾乎都做 B2C 新品比價（電商目錄價、購物車、跨店最低價）。它們不理解 C2C 二手搜尋頁的噪音：

| 平台 | 常見噪音 |
| :--- | :--- |
| 旋轉拍賣（Carousell） | 「1 元起標」引流、超高占位價、已售出仍留在搜尋結果、同一賣家連續洗版 |
| Facebook Marketplace | 搜尋卡片常常沒有穩定賣家連結，假價與重複標題混在同一頁 |
| 蝦皮二手區（Shopee） | 商品網址才能辨識店家，搜尋頁仍會混入異常標價與已售出卡片 |
| Coupang 酷澎台灣站（Coupang） | 搜尋卡片多半沒有穩定賣家連結，且常同時出現原價（刪除線）與特價，需要跳過原價並支援標題近似去重 |

使用者要自己用肉眼剔除引流價、占位價、陳舊已售出與洗版，無法在當前搜尋頁立刻看到剩下的有效均價與中位數。本擴充功能只處理這個缺口：在支援的 C2C 搜尋頁就地淨化結果，並顯示這一頁的行情摘要。所有解析、過濾與統計都在瀏覽器本機完成，不把頁面內容送到開發者的伺服器。

### 1.2 核心功能

1. **搜尋結果淨化**
   - **價格異常**：低於最低價、高於最高價、占位假價（例如 `99999`、`123456`、五位數以上重複數字或連號），以及在有效樣本足夠時用四分位距（IQR）標出的離群值。
   - **已售出超過 3 天**：卡片被判定為已售出，且刊登相對時間大於「已售保留天數」（預設 `3`）。已售出但頁面沒有日期時，預設也會過濾。
   - **同賣家重複洗版超過 3 次**：同一賣家在本次搜尋結果的出現次序大於上限（預設 `3`）時，第 4 筆起標記為洗版。
   - 預設以半透明呈現被過濾的卡片，可改成完全隱藏。頁頂橫幅可暫時顯示全部、在半透明與隱藏之間切換，或直接點擊「設定」按鈕開啟頁內設定彈窗（Shadow DOM Modal）。
2. **即時二手行情均價與中位數橫幅**
   - 只統計「這一次搜尋頁、且未被過濾」的有效價格。
   - 橫幅顯示平台名稱、均價、中位數，以及過濾筆數。統計橫幅畫在 Shadow DOM 裡，樣式不跟拍賣網站的 CSS 互相污染。
   - 這是當前頁面的即時摘要，不是跨日、跨站的歷史成交資料庫。
3. **Popup／頁內設定彈窗、多國語系與 Ko-fi 贊助卡**
   - 點擴充功能圖示開啟 Popup，或點擊頁頂橫幅的「設定」按鈕開啟頁內設定彈窗。變更會寫入 `chrome.storage.sync`，並同步到目前作用中的分頁。
   - 可調項目：總開關、顯示方式（半透明 / 完全隱藏）、最低價、最高價、已售保留天數、同賣家上限、是否排除 IQR 離群值、是否過濾沒有日期的已售出商品、各平台開關（含 Coupang 酷澎）、語言偏好（支援 10 種語系與阿拉伯文 RTL 排版，可自動偵測或手動切換）、重設預設值與手動檢查更新。
   - Popup 底部有 Ko-fi 贊助卡。咖啡杯圖示是本機 SVG，由 DOM API 建立，不載入任何外部圖片或遠端腳本。連結為 `https://ko-fi.com/M5I62BSS6T`，只在使用者點擊時用新分頁開啟。

預設設定：

| 項目 | 預設值 |
| :--- | :--- |
| 啟用過濾 | 開 |
| 顯示方式 | 半透明（`dimmed`） |
| 最低價 | `10`（低於這個數字才過濾，所以 `1` 元引流會被標出） |
| 最高價 | `99999` |
| IQR 離群值 | 開；未被其他規則過濾、且有有效價格的卡片至少 5 筆才計算 |
| 已售保留天數 | `3`（大於 3 天才算過期已售出） |
| 過濾沒有日期的已售出 | 開 |
| 同賣家上限 | `3`（第 4 筆起算洗版） |
| 四個平台開關 | 全部開（旋轉拍賣、蝦皮、Facebook Marketplace、Coupang 酷澎） |
| 語言偏好 | `auto`（依瀏覽器語言自動偵測；支援 10 種語系與 RTL） |

### 1.3 支援平台與限制

Content Script 只注入下列 7 條網址（與 `public/manifest.json` 的 `content_scripts.matches` 一致）：

- `https://tw.carousell.com/*`
- `https://carousell.com/*`
- `https://shopee.tw/*`
- `https://www.facebook.com/marketplace*`
- `https://m.facebook.com/marketplace*`
- `https://www.tw.coupang.com/*`
- `https://tw.coupang.com/*`

| 平台 | 搜尋頁怎麼認 | 賣家怎麼認 | 限制 |
| :--- | :--- | :--- | :--- |
| 旋轉拍賣 | 主機為 `carousell.com` 或其子網域，且路徑不是商品頁 `/p/...` | 卡片內指向 `/u/{seller}` 的連結 | Manifest 目前只授權 `tw.carousell.com` 與 `carousell.com`。其他國家子網域即使轉接器認得，也不會被注入 |
| 蝦皮 | 主機為 `shopee.tw`（含子網域），且網址解不出單一商品身份時視為搜尋頁 | 從商品網址解析 `shopId`，當作 `sellerId` | 只支援 `shopee.tw`。現代網址 `-i.{shopId}.{itemId}` 與舊網址 `/product/{shopId}/{itemId}` 都會解析。商品詳情頁不掛橫幅、不過濾 |
| Facebook Marketplace | `www.facebook.com` 或 `m.facebook.com`，路徑在 `/marketplace` 底下，且不是單一商品頁 `/marketplace/item/...` | **標題降級**：搜尋卡片通常沒有賣家 id。沒有 `sellerId` 時，用正規化標題（只留字母與數字、長度至少 4）把重複洗版歸成同一組；標題更短則該卡單獨計算，不誤判成洗版 | 賣家身份是標題近似，不是帳號 id。改一個字可能被看成不同賣家。只處理 Marketplace 路徑，不注入整個 facebook.com |
| Coupang 酷澎台灣站 | 主機為 `tw.coupang.com` 或其子網域（如 `www.tw.coupang.com`），且路徑不是商品頁 `/products/...` 或 `/vp/products/...` | **標題降級**：搜尋卡片通常沒有賣家 id。沒有 `sellerId` 時，用正規化標題（只留字母與數字、長度至少 4）把重複洗版歸成同一組；標題更短則該卡單獨計算 | Manifest 只授權 `www.tw.coupang.com/*` 與 `tw.coupang.com/*`。商品詳情頁（`/products/...`、`/vp/products/...`）不掛橫幅、不過濾；抓價會跳過 `<del>` / `<s>` 原價並忽略 `/np/products/brand-shop` 品牌館連結 |

其他限制：

- 商品詳情頁（旋轉拍賣 `/p/...`、蝦皮單一商品網址、Marketplace `/marketplace/item/...`、Coupang `/products/...` 與 `/vp/products/...`）會清掉效果，不顯示橫幅。
- 價格、售出狀態與相對時間都從頁面上公開的卡片文字解析。網站改版後，選擇器或文案一變就可能抓不到，需要改轉接器再發新版。
- 行情數字只代表目前這一頁過濾後剩下的標價，不能當成成交均價或投資建議。
- 沒有帳號系統、沒有分析 SDK、沒有遠端程式碼。設定（包含 `locale` 語系偏好）只放在 `chrome.storage.sync` 的鍵 `c2cPriceFilterConfig`。
- 多國語系內建 10 種語言（`en`、`zh-TW`、`zh-CN`、`es`、`hi`、`ar`、`pt-BR`、`fr`、`ru`、`ja`，含阿拉伯文 RTL 版面），`public/_locales/*/messages.json` 與介面文案同步支援。

---

## 2. 本機開發、載入測試與打包指令

以下指令的工作目錄都是原始碼根目錄：

```bash
cd /Users/glen/Desktop/chrome_extension/c2c-price-filter
```

### 2.1 常用指令

| 指令 | 作用 |
| :--- | :--- |
| `pnpm run typecheck` | `tsc --noEmit`，只做型別檢查 |
| `pnpm run test` | `vitest run`，跑單元測試 |
| `pnpm run build` | 先建 Content Script，再以 `--mode popup` 建 Popup |
| `pnpm run zip` | 先執行 `build`，再把 `dist/` 內容壓成 zip |
| `pnpm run generate:icons` | 產生占位用的 16 / 48 / 128 PNG 到 `public/icons/`。正式上架請改用自己的圖，不要拿占位圖送審 |

建議送審前依序跑：

```bash
pnpm run typecheck
pnpm run test
pnpm run build
pnpm run zip
```

`pnpm run zip` 會在原始碼根目錄產出：

```text
/Users/glen/Desktop/chrome_extension/c2c-price-filter/c2c-price-filter-v0.2.0.zip
```

檔名版號來自 `package.json` 的 `version`。腳本在 `dist/` 裡執行 `zip`，因此 `manifest.json` 位於 zip **根目錄**，不會多包一層 `dist/`。送審前確認：

```bash
unzip -l c2c-price-filter-v0.2.0.zip | head
```

清單開頭應直接看得到 `manifest.json`、`content.js`、`icons/`、`popup/`、`_locales/`。確認後，把這份 zip 複製到上架資產目錄再上傳，不要上傳整個原始碼資料夾：

```bash
cp c2c-price-filter-v0.2.0.zip \
  /Users/glen/Desktop/chrome_extension/c2c-price-filter/upload_chrome_extension/
```

技術要點（送審與後續改版都沿用）：

- Content Script 由 Vite library mode 打成自包含 IIFE，輸出 `dist/content.js`，動態 import 會內聯，不依賴頁面的模組環境。
- 統計橫幅使用 `attachShadow({ mode: 'open' })`，橫幅 CSS 只活在 Shadow root 裡。
- Popup 輸出 `dist/popup/index.html`、`popup.js`、`popup.css`。建置會拿掉 Vite 注入的 `crossorigin`，避免擴充功能頁面擋下本機資源。
- Ko-fi 圖示是 Popup 內嵌 SVG，不連外部圖片。
- 打包前 `dist/manifest.json` 必須存在，否則 `pnpm run zip` 會直接失敗。

### 2.2 Chrome 本機載入步驟

1. 先在原始碼目錄執行 `pnpm run build`，確認產生 `dist/manifest.json`。
2. 打開 Chrome，網址列輸入 `chrome://extensions/`。
3. 右上角打開「開發人員模式」。
4. 點「載入未封裝項目」。
5. 選資料夾 `/Users/glen/Desktop/chrome_extension/c2c-price-filter/dist`（選 `dist/`，不要選專案根目錄）。
6. 打開旋轉拍賣、蝦皮、Facebook Marketplace 或 Coupang 酷澎的**搜尋結果頁**，確認頁頂出現行情橫幅，異常卡片變半透明。
7. 點工具列圖示（或頁頂橫幅的「設定」按鈕開啟頁內設定彈窗），改最低價、同賣家上限或語言偏好，確認目前分頁立刻重算／切換。再到 `chrome://extensions/` 重新載入擴充功能，確認設定還在。
8. 改過程式後要重新 `pnpm run build`，再在 `chrome://extensions/` 對這個擴充功能按重新載入。本機載入看的是 `dist/`，不是 zip。

### 2.3 圖示規格與替換指令

擴充功能本體需要三張正方形 PNG，放在原始碼的 `public/icons/`，建置時會複製到 `dist/icons/`：

| 檔名 | 尺寸 | 用途 |
| :--- | :--- | :--- |
| `icon16.png` | 16×16 | 工具列小圖 |
| `icon48.png` | 48×48 | 擴充功能管理頁 |
| `icon128.png` | 128×128 | 安裝圖示、Chrome Web Store 也要求至少一張 128×128 |
| `store_icon_128.png` | 128×128 | 只放在上架資產目錄，給商店資訊的圖示欄位。可與 `icon128.png` 同一張圖 |

`sips -z` 的參數順序是「高度、寬度」。正方形圖示兩邊相同。來源圖請先做成正方形，再縮小，避免被拉變形。

```bash
MASTER="/Users/glen/Desktop/chrome_extension/upload_chrome_extension/c2c-price-filter/master.png"
ICONS="/Users/glen/Desktop/chrome_extension/c2c-price-filter/public/icons"
STORE="/Users/glen/Desktop/chrome_extension/upload_chrome_extension/c2c-price-filter"

sips -z 16 16 "$MASTER" --out "$ICONS/icon16.png"
sips -z 48 48 "$MASTER" --out "$ICONS/icon48.png"
sips -z 128 128 "$MASTER" --out "$ICONS/icon128.png"
sips -z 128 128 "$MASTER" --out "$STORE/store_icon_128.png"
```

換成正式圖之後要重建，本機載入與 zip 才會帶上新圖：

```bash
cd /Users/glen/Desktop/chrome_extension/c2c-price-filter
pnpm run build
pnpm run zip
```

商店截圖與宣傳圖塊的尺寸在下一節。若原圖比例不對，先置中裁切再輸出（`sips` 的裁切參數同樣是高度在前、寬度在後）：

```bash
SHOT="/path/to/raw-screenshot.png"
STORE="/Users/glen/Desktop/chrome_extension/upload_chrome_extension/c2c-price-filter"

sips --cropToHeightWidth 800 1280 "$SHOT" --out "$STORE/screenshot_1280x800.png"
sips --cropToHeightWidth 400 640 "$SHOT" --out "$STORE/screenshot_640x400.png"
sips --cropToHeightWidth 280 440 "$SHOT" --out "$STORE/promo_440x280.png"
```

截圖請遮掉個人姓名、大頭貼、對話與精確定位。畫面要看得到行情橫幅與被半透明處理的卡片。

---

## 3. Chrome Web Store 商店資訊（Store Listing）填寫範例

到開發人員後台的該項目 → **商店資訊（Store listing）**。下列文字整段複製即可。說明欄位不要加 `<b>`、`<a>`、`<br>` 或 Markdown 連結；網址直接寫成完整 `https://` 文字，審核人員與使用者都看得到。

### 3.1 基本欄位

| 欄位 | 填寫範例 |
| :--- | :--- |
| 套件名稱 | `C2C 價格過濾` |
| 分類 | `Shopping` |
| 語言 | 預設語言選「中文（繁體）」；套件 `public/_locales/*/messages.json` 已內建 10 種語系。商店頁面可依需要新增 English 與其他語系說明 |
| 圖示 | `128×128` PNG，使用上架目錄的 `store_icon_128.png` |
| 截圖 | 至少 1 張、最多 5 張。每張為 `1280×800` 或 `640×400`，JPEG 或 24-bit PNG（不要帶透明通道） |
| 小型宣傳圖塊 | `440×280`，選填。沒有就留空，不要上傳尺寸不合的圖 |

簡短說明（商店 Summary，上限 132 字元）：

```text
在旋轉拍賣、蝦皮、Facebook Marketplace 與 Coupang 酷澎過濾異常價格、過期已售出與同賣家洗版，並顯示均價與中位數。
```

英文商店頁的簡短說明：

```text
Filter junk prices, stale sold items, and seller spam on Carousell, Shopee, Facebook Marketplace, and Coupang.
```

Manifest 的 `description`（`public/_locales/*/messages.json` 的 `extDescription`）維持這句，並同樣不要超過 132 字元：

```text
在旋轉拍賣、蝦皮購物、Facebook Marketplace 與 Coupang 酷澎過濾異常價格、過期已售出與同賣家洗版商品。
```

### 3.2 詳細說明字數與格式

- 詳細說明上限約 16,000 字元。
- 只貼純文字。空行、全形括號、`☕` 與 `👉` 可以用；HTML 標籤會被當成普通字元或被退回。
- Ko-fi 連結必須寫成完整網址：`https://ko-fi.com/M5I62BSS6T`。

### 3.3 繁體中文詳細說明（含 Ko-fi，純文字）

```text
逛旋轉拍賣、蝦皮、Facebook Marketplace 或 Coupang 酷澎找二手顯卡、相機、潮牌與各式商品，總是滿滿「1 元起標引流」、「99999 元占位」、「已售出不刪文」、「同一賣家狂洗版」嗎？
本擴充功能專為 C2C 二手拍賣與購物搜尋頁打造，所有運算皆在你的瀏覽器本機完成，不收集任何個人資料：
【核心功能】
1. 搜尋結果自動淨化
   - 自動識別並半透明化（或一鍵隱藏）「異常低價 / 假高價 / 離群值」、「已售出超過 3 天」、「同一賣家重複洗版超過 3 次」的商品卡片。
2. 即時二手行情均價 & 中位數
   - 自動統計當前頁面的有效商品價格，於頁頂顯示均價、中位數與過濾筆數，一秒看穿真實行情，不再當盤子。
3. 高度可自訂與多國語系
   - 支援旋轉拍賣、蝦皮購物、Facebook Marketplace 與 Coupang 酷澎，可透過右上角擴充功能彈出視窗（Popup）或直接點擊頁頂橫幅上的「設定」按鈕開啟頁內設定彈窗，隨時調整價格門檻、洗版上限、已售天數與顯示模式。
   - 內建 10 種語系並支援阿拉伯文 RTL 由右至左排版（English、繁體中文、简体中文、Español、हिन्दी、العربية、Português (Brasil)、Français、Русский、日本語），可自動偵測或手動切換。
────────────────────────
☕ 覺得這個小工具幫你省下時間與荷包嗎？
這是一款完全免費、無廣告、無追蹤的獨立開發工具。如果你喜歡這個專案，歡迎請我喝杯咖啡，支持我持續維護各大拍賣平台的版面更新與開發更多實用功能！
👉 贊助連結（Ko-fi）：https://ko-fi.com/M5I62BSS6T
感謝每一位支持者，祝你都能用甜價撿到好貨！
```

### 3.4 英文詳細說明（含 Ko-fi，純文字）

```text
Tired of browsing Carousell, Shopee, Facebook Marketplace, or Coupang for used GPUs, cameras, streetwear, and everyday finds only to be flooded with "$1 clickbait listings," "$99,999 placeholder prices," "sold items left up for traffic," and "sellers spamming the same listing"?
Built specifically for C2C secondhand marketplace and shopping search pages, this extension runs 100% locally in your browser and never collects any personal data:
[Key Features]
1. Automatic Search Result Cleanup
   - Automatically detects and dims (or hides with one click) listings with abnormal/placeholder/outlier prices, items marked sold for more than 3 days, and repeated spam listings from the same seller (over 3 occurrences).
2. Real-Time Market Average & Median Price
   - Calculates the real-time average and median price from valid listings on the current page and displays a clean summary bar at the top—so you can spot fair market value in one second and avoid overpaying.
3. Fully Customizable & Multi-Language
   - Supports Carousell, Shopee, Facebook Marketplace, and Coupang. Easily adjust price thresholds, seller spam limits, sold-item rules, and display modes anytime from the toolbar popup or via the in-page Settings button on the top banner (pop-up settings modal).
   - Built-in 10 languages with RTL layout support (English, 繁體中文, 简体中文, Español, हिन्दी, العربية, Português (Brasil), Français, Русский, 日本語), with automatic detection or manual switching.
────────────────────────
☕ Did this little tool save you time and money?
This is a 100% free, ad-free, and tracking-free indie project. If you find it helpful, consider buying me a coffee to support ongoing maintenance for marketplace layout updates and new features!
👉 Support on Ko-fi: https://ko-fi.com/M5I62BSS6T
Thank you to every supporter—happy bargain hunting!
```

---

## 4. Chrome Web Store 隱私權實務規範（Privacy Practices）填寫範例

路徑：該項目編輯頁 → **隱私權實務規範（Privacy practices）**。中文與英文接在同一欄即可，方便國際審核直接讀英文。每一段都要對得上單一用途，不要寫「擴充功能需要這個權限才能運作」這種空話。

### 4.1 帳號前置：聯絡電子郵件

送出隱私權分頁之前，先到 Chrome Web Store 開發人員帳號設定：

1. 打開開發人員後台的帳號（Account）設定。
2. 填寫聯絡電子郵件地址。
3. 到信箱點驗證信，狀態必須是已驗證。
4. 未驗證時，隱私權分頁會留下紅色警示，無法正常提交審查。

這個信箱是給 Google 與使用者聯絡開發者用的，不是擴充功能收集的資料。

### 4.2 單一用途說明（Single purpose description）

```text
在搜尋頁面（旋轉拍賣、蝦皮、Facebook Marketplace、Coupang 酷澎）自動過濾異常價格、陳舊已售出與同賣家洗版商品，並在頁面頂部即時計算有效商品的均價與中位數。
Filter abnormal prices, stale sold items, and repeated seller spam on marketplace and shopping search pages (Carousell, Shopee, Facebook Marketplace, and Coupang), and display real-time average and median price statistics at the top of the page.
```

### 4.3 `activeTab` 權限理由

```text
僅在使用者點擊擴充功能彈出視窗（Popup）調整過濾條件、平台開關或語系設定時，將最新設定同步傳送至目前作用中的拍賣／購物分頁並即時重新套用過濾，不會在背景存取其他分頁。
Used solely when the user opens the extension popup to update filter settings, platform toggles, or language preferences, sending the updated configuration to the currently active marketplace tab for immediate re-evaluation without accessing other tabs.
```

### 4.4 `storage` 權限理由

```text
用於在瀏覽器的本機／同步儲存空間（chrome.storage.sync）保存使用者的過濾與介面偏好設定（包含價格上下限、已售出天數門檻、同賣家洗版上限、半透明或隱藏模式、各平台開關以及語言偏好 locale），不儲存任何個人識別資訊。
Used to persist the user's filter and UI preferences (price thresholds, sold item age limit, seller spam cap, display mode, per-platform toggles, and locale preference) via chrome.storage.sync. No personal or sensitive user data is stored.
```

### 4.5 網站存取權限（Host permissions）理由

對應的主機就是 Manifest 裡的七條 matches，沒有 `<all_urls>`。

```text
僅於支援的拍賣與購物網站（https://tw.carousell.com/*、https://carousell.com/*、https://shopee.tw/*、https://www.facebook.com/marketplace*、https://m.facebook.com/marketplace*、https://www.tw.coupang.com/*、https://tw.coupang.com/*，共 7 個網域規則，無 <all_urls>）載入 Content Script，讀取頁面上公開的商品卡片標題、價格、賣家與售出狀態 DOM，在本機完成過濾與行情統計並插入頁頂統計橫幅與頁內設定彈窗，不傳送任何頁面資料至外部伺服器。
Required to inject the content script exclusively on the 7 supported marketplace and shopping host patterns (https://tw.carousell.com/*, https://carousell.com/*, https://shopee.tw/*, https://www.facebook.com/marketplace*, https://m.facebook.com/marketplace*, https://www.tw.coupang.com/*, and https://tw.coupang.com/*; no <all_urls>) to parse publicly visible listing cards (title, price, seller, sold status), apply visual filtering, and render the price statistics banner and in-page settings modal locally in the browser. No page data is transmitted externally.
```

### 4.6 遠端程式碼聲明

**你是否使用遠端程式碼（Are you using remote code）：選「否，我未使用遠端程式碼」。**

理由可以留在自己的筆記裡，表單若只有是否選項，選「否」即可：

- 所有 JS、CSS、SVG 都打包在 `dist/`，再放進 zip。
- Content Script 是自包含 IIFE，沒有遠端 `<script>`、沒有 `eval` 載入外部字串、沒有從伺服器拉程式碼。
- Ko-fi 只是使用者點擊後開啟的 https 連結，贊助卡圖示是本機 SVG，不是遠端圖片或遠端腳本。

### 4.7 資料使用聲明

**不要勾選任何資料收集類型**（個人識別資訊、健康、財務、驗證資訊、個人通訊、位置、網頁瀏覽紀錄、使用者活動、網站內容等）。本擴充功能不收集、也不向開發者伺服器傳輸任何使用者資料。

頁面上的標題、價格與售出狀態只在使用者自己的瀏覽器裡解析，用來畫半透明效果與頁頂橫幅，算完即丟。寫入 `chrome.storage.sync` 的只有過濾設定，沒有姓名、帳號、訊息或瀏覽歷史。

勾選最下方：

**「我聲明我的資料使用情形遵守《Chrome 線上應用程式商店開發人員計畫政策》」**（含認證勾選框）。

儲存草稿後，右上角與隱私權分頁的紅色警示應消失。再檢查商店資訊的圖示、至少一張合規截圖、分類與說明都已存檔，即可按「提交以供審查（Submit for review）」。
