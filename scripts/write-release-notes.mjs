import { writeFileSync } from 'node:fs'

const version = process.argv[2] ?? ''
if (!/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version)) {
  console.error('Usage: node scripts/write-release-notes.mjs <version>')
  process.exit(1)
}

const notes = `## 繁體中文

C2C 價格過濾 v${version}。

- 在旋轉拍賣、蝦皮與 Facebook Marketplace 搜尋頁過濾異常價格、過期已售出與同賣家洗版
- 以 Shadow DOM 顯示當頁均價與中位數
- Popup 可調整設定，並可手動檢查 GitHub Releases 更新

手動安裝：下載 \`c2c-price-filter-v${version}.zip\`，解壓後於 chrome://extensions/ 開啟開發人員模式，選擇「載入未封裝項目」。

## English

C2C Price Filter v${version}.

- Filter abnormal prices, stale sold listings, and seller spam on Carousell, Shopee, and Facebook Marketplace search pages
- Show this page average and median in a Shadow DOM banner
- Adjust filters in the popup and manually check GitHub Releases

Manual install: unzip \`c2c-price-filter-v${version}.zip\`, then load the unpacked folder at chrome://extensions/ with Developer mode enabled.
`

writeFileSync('release-notes.md', `${notes.trim()}\n`)
