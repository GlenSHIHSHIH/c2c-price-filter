# Coupang 酷澎台灣站平台支援紀錄

## 1. 變更摘要

本次更新為 `c2c-price-filter` 新增 **Coupang 酷澎台灣站**（`https://www.tw.coupang.com/` 與 `https://tw.coupang.com/`）的搜尋與分類列表頁支援，包含平台轉接器、Manifest 注入規則、Popup 開關、10 國語系翻譯與單元測試。

---

## 2. 轉接器與契約設計

### 2.1 Coupang Adapter（`src/adapters/coupang.ts`、`src/adapters/registry.ts`）

- **`platformId`**：`'coupang'`（已擴充 `src/types/index.ts` 之 `PlatformId` 為 `'carousell' | 'shopee' | 'facebook_marketplace' | 'coupang'`，並於 `src/adapters/registry.ts` 註冊 `coupangAdapter`）。
- **`matches(url)`**：檢查 `url.hostname.toLowerCase()` 是否為 `tw.coupang.com` 或 `.tw.coupang.com` 結尾的子網域（涵蓋 `www.tw.coupang.com` 與 `tw.coupang.com`）。
- **`isSearchPage(url)`**：`this.matches(url) && !/^\/products(?:\/|$)/.test(url.pathname) && !/^\/vp\/products(?:\/|$)/.test(url.pathname)`；搜尋頁（`/search`、`/np/search`）與分類頁（`/np/categories/...`）皆回傳 `true`，單一商品詳情頁（`/products/...`、`/vp/products/...`）回傳 `false`（不掛載橫幅亦不過濾）。
- **`extractListings(root)`**：
  - 透過 `collectAnchors` 收集 pathname 符合 `/^\/products\/(?:.*-)?(\d+)\/?$/` 或 `/^\/vp\/products\/(\d+)/` 的連結，取出數字商品 `id` 並去重（避免同一張卡片的圖片連結與標題連結重複計算，同時忽略 `/np/products/brand-shop` 等非商品頁連結）。
  - 使用 `climbToCard(anchor, coupangId)` 定位單張商品卡片根節點，並呼叫 `buildListing({ platform: 'coupang', id, card, anchor, sellerId: null, sellerName: null })` 抽取價格、標題與缺貨／售出狀態；`findPriceText` 會跳過 `<del>` 與 `<s>` 刪除線原價節點，優先保留實際售價。
  - 由於 Coupang 搜尋卡片不提供賣家 ID，`sellerId` 與 `sellerName` 維持 `null`；由 `filterEngine` 依正規化標題（移除非文字數字字元且長度 ≥ 4）對重複洗版進行分組。
- **`getBannerMountTarget(doc)`**：回傳 `getPageBannerMount(doc)`。

### 2.2 Manifest 與權限（`public/manifest.json`）

- 於 `content_scripts[0].matches` 新增：
  - `"https://www.tw.coupang.com/*"`
  - `"https://tw.coupang.com/*"`

### 2.3 設定與向後相容性（`src/storage/config.ts`）

- `DEFAULT_FILTER_CONFIG.platforms` 新增 `coupang: true`。
- `normalizeFilterConfig()` 透過 `readBoolean(platformsInput.coupang, DEFAULT_FILTER_CONFIG.platforms.coupang)` 讀取 `platforms.coupang`；既有 `chrome.storage.sync` 設定若缺少 `coupang` 欄位，會自動回退預設值 `true`，確保無痛升級。

### 2.4 Popup 與多國語系（`src/popup/popup.ts`、`src/i18n/`、`public/_locales/`）

- `PLATFORM_FIELDS` 新增 `{ id: 'coupang', name: 'platformCoupang', labelKey: 'platformCoupang' }`，`readForm()` 同步讀取 `platformCoupang` 核取狀態。
- `src/i18n/index.ts` 之 `PLATFORM_NAME_KEYS` 新增 `coupang: 'platformCoupang'`；全部 10 個語系檔均補齊 `platformCoupang`（`en` 為 `Coupang`，`zh-TW`/`zh-CN` 為 `Coupang 酷澎`，`ja` 為 `Coupang（クーパン）`，其餘為 `Coupang`）。
- 全部 10 個 `public/_locales/*/messages.json` 的 `extDescription` 皆納入 Coupang 並維持長度 `<= 132` 字元限制。

---

## 3. 異動與新增檔案清單

### 新增檔案
- `src/adapters/coupang.ts`
- `docs/coupang_platform.md`

### 修改檔案
- `src/adapters/dom.ts`（`findPriceText` 跳過 `<del>` / `<s>` 刪除線原價）
- `src/types/index.ts`
- `src/storage/config.ts`
- `src/adapters/registry.ts`
- `src/popup/popup.ts`
- `src/i18n/index.ts`
- `src/i18n/locales/{en,zh-TW,zh-CN,es,hi,ar,pt-BR,fr,ru,ja}.ts`
- `public/manifest.json`
- `public/_locales/{en,zh_TW,zh_CN,es,hi,ar,pt_BR,fr,ru,ja}/messages.json`
- `tests/adapters/adapters.test.ts`
- `tests/storage/config.test.ts`
- `tests/popup/popup.test.ts`
- `tests/i18n/i18n.test.ts`
- `README.md`
