# i18n 多國語系重構與功能變更紀錄

## 1. 變更摘要

本次更新為 `c2c-price-filter` 導入完整的 10 國語系（`en`、`zh-TW`、`zh-CN`、`es`、`hi`、`ar`、`pt-BR`、`fr`、`ru`、`ja`）與阿拉伯文 RTL（`dir="rtl"`）支援，涵蓋：

- **i18n 核心模組（`src/i18n/`）**：以 `en.ts` 為 `MessageKey` 唯一型別來源，提供 `resolveLocale`、`t`（含 `{placeholder}` 參數代入與英文回退）、`isRtl`、`platformDisplayName` 等共用工具；強制所有 10 個語系實作全部鍵值。
- **Chrome 原生 Manifest 本地化（`public/_locales/*/messages.json`、`public/manifest.json`）**：設定 `default_locale: "en"`，並以 `__MSG_extName__`、`__MSG_extDescription__`、`__MSG_actionTitle__` 取代寫死中文。
- **Popup 介面在地化、設定說明與即時切換（`src/popup/`）**：
  - 移除 `innerHTML` 模板拼接，改以純 DOM API / `textContent` 安全建立元件。
  - 新增 `<select name="locale">` 語系下拉選單（`auto` + 10 國語系），並在各設定項目下方加入 `<small class="hint">` 說明文字。
  - 切換語系或重設預設值時，立即更新 `document.documentElement.lang`、`document.documentElement.dir`、`document.title` 並重繪 Popup 表單與狀態。
- **Content Script 與核心引擎在地化**：過濾原因標籤／細節、統計橫幅文字／RTL 屬性、多原因串接分隔符（`listSeparator`）全面依解析語系輸出。

---

## 2. 資料結構與契約異動

### 2.1 `FilterConfig` Schema 變更（`src/types/index.ts`、`src/storage/config.ts`）

- 新增欄位：`locale: LocalePreference`（型別為 `'auto' | LocaleId`）。
- 預設值：`DEFAULT_FILTER_CONFIG.locale = 'auto'`。
- Storage Key：維持 `c2cPriceFilterConfig` 不變（`chrome.storage.sync`）。
- 向後相容性：既有儲存設定缺少 `locale` 或帶入非法字串時，`normalizeFilterConfig()` 會自動消毒回退為 `'auto'`，不影響既有使用者設定。

### 2.2 `versionCheck` 回傳型別變更（`src/core/versionCheck.ts`）

- `UpdateCheckResult` 在 `status: 'error'` 時移除原本寫死語言的 `message: string` 欄位，改為結構化錯誤碼：
  - `errorCode: UpdateCheckErrorCode`（`'http_error' | 'invalid_payload' | 'invalid_version' | 'timeout' | 'network'`）
  - `httpStatus?: number`（當 `errorCode === 'http_error'` 時提供 HTTP 狀態碼）
- Popup 依當前語系將 `errorCode` 對應至 `updateErrorHttp`、`updateErrorInvalidPayload`、`updateErrorInvalidVersion`、`updateErrorTimeout`、`updateErrorNetwork` 顯示文字。

### 2.3 `PlatformAdapter` 介面精簡（`src/types/index.ts`、`src/adapters/*.ts`）

- 移除 `PlatformAdapter.displayName` 屬性。
- 改由 `src/i18n/index.ts` 提供 `platformDisplayName(locale, platformId)` 統一依語系取得平台顯示名稱（對應 `platformCarousell`、`platformShopee`、`platformFacebook`）。

---

## 3. 異動與新增檔案清單

### 新增檔案
- `src/i18n/index.ts`
- `src/i18n/messages.ts`
- `src/i18n/locales/{en,zh-TW,zh-CN,es,hi,ar,pt-BR,fr,ru,ja}.ts`
- `public/_locales/{en,zh_TW,zh_CN,es,hi,ar,pt_BR,fr,ru,ja}/messages.json`
- `tests/i18n/i18n.test.ts`
- `tests/popup/popup.test.ts`
- `docs/i18n_changes.md`

### 修改檔案
- `src/types/index.ts`
- `src/storage/config.ts`
- `src/core/versionCheck.ts`
- `src/core/filterEngine.ts`
- `src/content/renderer.ts`
- `src/content/index.ts`
- `src/adapters/carousell.ts`
- `src/adapters/shopee.ts`
- `src/adapters/facebookMarketplace.ts`
- `src/popup/popup.ts`
- `src/popup/popup.css`
- `src/popup/index.html`
- `public/manifest.json`
- `tests/core/versionCheck.test.ts`
- `tests/storage/config.test.ts`
- `tests/core/filterEngine.test.ts`
- `tests/content/renderer.test.ts`
- `README.md`
