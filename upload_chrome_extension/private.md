二、回到商品編輯頁的「隱私權實務規範（Privacy practices）」分頁，依序填入 5 項
以下皆提供 中文 + 英文 版本，直接整段複製貼上可讓 Chrome Web Store 國際審核團隊更快放行。

1. 單一用途說明（Single purpose description）

在搜尋頁面（旋轉拍賣、蝦皮、Facebook Marketplace、Coupang 酷澎）自動過濾異常價格、陳舊已售出與同賣家洗版商品，並在頁面頂部即時計算有效商品的均價與中位數。
Filter abnormal prices, stale sold items, and repeated seller spam on marketplace and shopping search pages (Carousell, Shopee, Facebook Marketplace, and Coupang), and display real-time average and median price statistics at the top of the page.
2. 需要 activeTab 權限的理由

僅在使用者點擊擴充功能彈出視窗（Popup）調整過濾條件、平台開關或語系設定時，將最新設定同步傳送至目前作用中的拍賣／購物分頁並即時重新套用過濾，不會在背景存取其他分頁。
Used solely when the user opens the extension popup to update filter settings, platform toggles, or language preferences, sending the updated configuration to the currently active marketplace tab for immediate re-evaluation without accessing other tabs.
3. 需要 storage 權限的理由

用於在瀏覽器的本機／同步儲存空間（chrome.storage.sync）保存使用者的過濾與介面偏好設定（包含價格上下限、已售出天數門檻、同賣家洗版上限、半透明或隱藏模式、各平台開關以及語言偏好 locale），不儲存任何個人識別資訊。
Used to persist the user's filter and UI preferences (price thresholds, sold item age limit, seller spam cap, display mode, per-platform toggles, and locale preference) via chrome.storage.sync. No personal or sensitive user data is stored.
4. 需要網站存取權限（Host permissions）的理由

僅於支援的拍賣與購物網站（https://tw.carousell.com/*、https://carousell.com/*、https://shopee.tw/*、https://www.facebook.com/marketplace*、https://m.facebook.com/marketplace*、https://www.tw.coupang.com/*、https://tw.coupang.com/*，共 7 個網域規則，無 <all_urls>）載入 Content Script，讀取頁面上公開的商品卡片標題、價格、賣家與售出狀態 DOM，在本機完成過濾與行情統計並插入頁頂統計橫幅與頁內設定彈窗，不傳送任何頁面資料至外部伺服器。
Required to inject the content script exclusively on the 7 supported marketplace and shopping host patterns (https://tw.carousell.com/*, https://carousell.com/*, https://shopee.tw/*, https://www.facebook.com/marketplace*, https://m.facebook.com/marketplace*, https://www.tw.coupang.com/*, and https://tw.coupang.com/*; no <all_urls>) to parse publicly visible listing cards (title, price, seller, sold status), apply visual filtering, and render the price statistics banner and in-page settings modal locally in the browser. No page data is transmitted externally.
5. 遠端程式碼 & 資料使用聲明（頁面中下方）
你是否使用遠端程式碼（Are you using remote code）：選 「否，我未使用遠端程式碼」（本外掛所有 JS/CSS/SVG 皆已打包在本地 dist/ 內）。
資料使用（Data usage）：
所有資料收集類型（個人識別資訊、網站活動、位置等）全部不要勾選（本外掛完全不收集也不傳輸任何使用者資料）。
勾選最下方的 「我聲明我的資料使用情形遵守《Chrome 線上應用程式商店開發人員計畫政策》」（含認證勾選框）。
全部儲存草稿後，右上角原本的紅色警示就會全部消失，即可點擊 「提交以供審查（Submit for review）」。